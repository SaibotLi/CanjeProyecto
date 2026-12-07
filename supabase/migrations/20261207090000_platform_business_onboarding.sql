begin;

alter table public.businesses add column is_published boolean not null default true;
drop policy public_read on public.businesses;
create policy public_read on public.businesses for select to anon, authenticated
  using (is_active and is_published);

create table private.business_onboarding (
  business_id uuid primary key references public.businesses(id),
  owner_user_id uuid references public.profiles(id) on delete set null,
  created_by uuid not null,
  request_id uuid not null,
  requested_loyalty boolean not null,
  created_at timestamptz not null default now(),
  published_by uuid,
  published_at timestamptz,
  unique (created_by, request_id)
);
alter table private.business_onboarding enable row level security;
revoke all on private.business_onboarding from public, anon, authenticated, service_role;

create function private.require_platform_onboarding_admin()
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if (select auth.jwt()->>'aal') is distinct from 'aal2'
    or not private.is_platform_admin()
    or not exists (
      select 1 from auth.users u where u.id = (select auth.uid())
        and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until <= now())
    ) then
    raise exception using errcode = 'PT403', message = 'platform_access_required';
  end if;
  -- Serialize a mutation with revocation of its platform grant.
  perform 1 from private.platform_admins where user_id = (select auth.uid()) for share;
  if not found then raise exception using errcode = 'PT403', message = 'platform_access_required'; end if;
end;
$$;

create function private.platform_create_business(p_name text, p_slug text, p_email text, p_loyalty boolean, p_request uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  owner_id uuid;
  result uuid;
  prior record;
begin
  perform private.require_platform_onboarding_admin();
  if p_request is null or p_loyalty is null or p_name is null or p_slug is null
    or p_email is null or char_length(p_email) > 254 then
    raise exception using errcode = 'PT400', message = 'invalid_business_request';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text || ':' || p_request::text, 0));
  select u.id into owner_id
    from private.auth_canonical_emails e join auth.users u on u.id = e.user_id
    where e.canonical_email = private.canonical_email(p_email)
      and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until <= now());
  if owner_id is null then raise exception using errcode = 'PT400', message = 'confirmed_owner_required'; end if;

  select o.*, b.name, b.slug into prior from private.business_onboarding o
    join public.businesses b on b.id = o.business_id where o.created_by = actor and o.request_id = p_request;
  if found then
    if (prior.owner_user_id, prior.name, prior.slug, prior.requested_loyalty)
      is distinct from (owner_id, p_name, p_slug, p_loyalty) then
      raise exception using errcode = 'PT409', message = 'onboarding_request_mismatch';
    end if;
    return prior.business_id;
  end if;

  result := private.provision_business(owner_id, p_name, p_slug, false);
  update public.businesses set is_published = false where id = result;
  insert into private.business_onboarding (business_id, owner_user_id, created_by, request_id, requested_loyalty)
    values (result, owner_id, actor, p_request, p_loyalty);
  return result;
end;
$$;

create function private.platform_publish_business(p_business uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare onboarding private.business_onboarding%rowtype;
begin
  perform private.require_platform_onboarding_admin();
  select * into onboarding from private.business_onboarding where business_id = p_business for update;
  if not found then raise exception using errcode = 'PT404', message = 'draft_unavailable'; end if;
  if onboarding.published_at is not null then return; end if;
  if not exists (select 1 from public.business_memberships m join auth.users u on u.id = m.user_id
    where m.business_id = p_business and m.user_id = onboarding.owner_user_id and m.role = 'admin'
      and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until <= now())) then
    raise exception using errcode = 'PT400', message = 'confirmed_owner_required';
  end if;
  if not exists (select 1 from public.menu_items i join public.menu_categories c
    on c.id = i.category_id and c.business_id = i.business_id
    where i.business_id = p_business and i.is_active and c.is_active) then
    raise exception using errcode = 'PT400', message = 'active_menu_required';
  end if;
  update public.businesses set is_published = true where id = p_business and is_active;
  if not found then raise exception using errcode = 'PT400', message = 'draft_unavailable'; end if;
  update public.business_entitlements set loyalty_enabled = onboarding.requested_loyalty where business_id = p_business;
  update public.loyalty_settings set points_enabled = onboarding.requested_loyalty where business_id = p_business;
  update private.business_onboarding set published_by = auth.uid(), published_at = now() where business_id = p_business;
end;
$$;

create function public.platform_create_business(p_name text, p_slug text, p_email text, p_loyalty boolean, p_request uuid)
returns uuid language sql security invoker set search_path = '' as $$
  select private.platform_create_business(p_name, p_slug, p_email, p_loyalty, p_request)
$$;
create function public.platform_publish_business(p_business uuid)
returns void language sql security invoker set search_path = '' as $$
  select private.platform_publish_business(p_business)
$$;

revoke all on function private.require_platform_onboarding_admin(),
  private.platform_create_business(text,text,text,boolean,uuid), private.platform_publish_business(uuid),
  public.platform_create_business(text,text,text,boolean,uuid), public.platform_publish_business(uuid)
  from public, anon, authenticated, service_role;
grant execute on function private.platform_create_business(text,text,text,boolean,uuid), private.platform_publish_business(uuid),
  public.platform_create_business(text,text,text,boolean,uuid), public.platform_publish_business(uuid) to authenticated;

commit;
