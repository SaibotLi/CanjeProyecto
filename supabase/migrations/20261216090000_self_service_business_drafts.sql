begin;

create function public.create_my_business_draft(p_name text, p_slug text, p_loyalty boolean, p_request uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  prior record;
  draft_id uuid;
begin
  if actor is null or not exists (
    select 1 from auth.users u
    where u.id = actor and u.email_confirmed_at is not null
      and (u.banned_until is null or u.banned_until <= now())
  ) then
    raise exception using errcode = 'PT403', message = 'confirmed_owner_required';
  end if;
  if p_request is null or p_loyalty is null or p_name is null or p_slug is null
    or char_length(p_name) not between 1 and 120 or p_name <> btrim(p_name)
    or char_length(p_slug) > 80 or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    or p_slug in ('frames', 'marketing', 'menu-library') then
    raise exception using errcode = 'PT400', message = 'invalid_business_request';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text || ':' || p_request::text, 0));
  select o.business_id, o.owner_user_id, o.requested_loyalty, b.name, b.slug
  into prior
  from private.business_onboarding o
  join public.businesses b on b.id = o.business_id
  where o.created_by = actor and o.request_id = p_request;
  if found then
    if (prior.owner_user_id, prior.name, prior.slug, prior.requested_loyalty)
      is distinct from (actor, p_name, p_slug, p_loyalty) then
      raise exception using errcode = 'PT409', message = 'onboarding_request_mismatch';
    end if;
    return prior.business_id;
  end if;

  draft_id := private.provision_business(actor, p_name, p_slug, false);
  update public.businesses set is_published = false where id = draft_id;
  insert into private.business_onboarding (business_id, owner_user_id, created_by, request_id, requested_loyalty)
    values (draft_id, actor, actor, p_request, p_loyalty);
  return draft_id;
end;
$$;

revoke all on function public.create_my_business_draft(text,text,boolean,uuid) from public, anon, authenticated, service_role;
grant execute on function public.create_my_business_draft(text,text,boolean,uuid) to authenticated;
notify pgrst, 'reload schema';

commit;
