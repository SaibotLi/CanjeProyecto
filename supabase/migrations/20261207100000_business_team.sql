begin;

create table private.business_ownership (
  business_id uuid primary key references public.businesses(id),
  owner_user_id uuid references public.profiles(id) on delete set null
);
insert into private.business_ownership select business_id, owner_user_id from private.business_onboarding;

create table private.business_team_events (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.businesses(id),
  actor_user_id uuid not null,
  subject_user_id uuid not null,
  previous_owner_id uuid,
  action text not null check (action in ('staff_added','staff_removed','owner_assigned')),
  created_at timestamptz not null default now()
);
alter table private.business_ownership enable row level security;
alter table private.business_team_events enable row level security;
revoke all on private.business_ownership, private.business_team_events from public, anon, authenticated, service_role;

create function private.initialize_business_ownership()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  insert into private.business_ownership values (new.business_id,new.owner_user_id);
  return new;
end;
$$;
create trigger initialize_business_ownership after insert on private.business_onboarding
  for each row execute function private.initialize_business_ownership();

create table private.business_team_lookup_limits (
  actor_user_id uuid primary key,
  hour_start timestamptz not null,
  attempts integer not null
);
alter table private.business_team_lookup_limits enable row level security;
revoke all on private.business_team_lookup_limits from public, anon, authenticated, service_role;

create function private.consume_business_team_lookup()
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  insert into private.business_team_lookup_limits as limits values (auth.uid(), date_trunc('hour', now()), 1)
    on conflict (actor_user_id) do update
      set hour_start=excluded.hour_start,
          attempts=case when limits.hour_start=excluded.hour_start then limits.attempts+1 else 1 end
      where limits.hour_start<excluded.hour_start or limits.attempts<30;
  return found;
end;
$$;

create function private.confirmed_team_user(p_email text)
returns uuid language sql stable security invoker set search_path = '' as $$
  select u.id from private.auth_canonical_emails e join auth.users u on u.id=e.user_id
  join public.profiles p on p.id=u.id
  where char_length(p_email)<=254 and e.canonical_email=private.canonical_email(p_email)
    and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
$$;

create function private.require_business_owner(p_business uuid)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.businesses where id=p_business and is_active for share;
  if not found then raise exception using errcode='PT403', message='business_owner_required'; end if;
  perform 1 from private.business_ownership o
    join public.businesses b on b.id=o.business_id
    join public.business_memberships m on m.business_id=o.business_id and m.user_id=o.owner_user_id
    join auth.users u on u.id=o.owner_user_id
  where b.id=p_business and b.is_active and m.role='admin' and u.id=(select auth.uid())
    and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
  for share of o,m,u;
  if not found then raise exception using errcode='PT403', message='business_owner_required'; end if;
end;
$$;

create function private.list_business_staff(p_business uuid)
returns table(user_id uuid, display_name text) language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_business_owner(p_business);
  return query select m.user_id,p.display_name from public.business_memberships m
    join public.profiles p on p.id=m.user_id where m.business_id=p_business and m.role='staff'
    order by p.display_name nulls last,m.user_id;
end;
$$;

create function private.add_business_staff(p_business uuid,p_email text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare member_id uuid;
begin
  perform private.require_business_owner(p_business);
  if not private.consume_business_team_lookup() then return null; end if;
  member_id:=private.confirmed_team_user(p_email);
  if member_id is null then return null; end if;
  insert into public.business_memberships(business_id,user_id,role) values(p_business,member_id,'staff')
    on conflict (business_id,user_id) do nothing;
  if not found then return false; end if;
  insert into private.business_team_events(business_id,actor_user_id,subject_user_id,action)
    values(p_business,auth.uid(),member_id,'staff_added');
  return true;
end;
$$;

create function private.remove_business_staff(p_business uuid,p_user uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_business_owner(p_business);
  delete from public.business_memberships where business_id=p_business and user_id=p_user and role='staff';
  if not found then return false; end if;
  insert into private.business_team_events(business_id,actor_user_id,subject_user_id,action)
    values(p_business,auth.uid(),p_user,'staff_removed');
  return true;
end;
$$;

create function private.platform_assign_owner(p_business uuid,p_email text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare member_id uuid; previous_owner uuid;
begin
  perform private.require_platform_onboarding_admin();
  perform 1 from public.businesses where id=p_business and is_active for update;
  if not found then raise exception using errcode='PT404',message='business_unavailable'; end if;
  if not private.consume_business_team_lookup() then return null; end if;
  member_id:=private.confirmed_team_user(p_email);
  if member_id is null then return null; end if;
  select owner_user_id into previous_owner from private.business_ownership where business_id=p_business for update;
  if previous_owner=member_id then return false; end if;
  insert into public.business_memberships(business_id,user_id,role) values(p_business,member_id,'admin')
    on conflict (business_id,user_id) do update set role=excluded.role;
  insert into private.business_ownership values(p_business,member_id)
    on conflict(business_id) do update set owner_user_id=excluded.owner_user_id;
  insert into private.business_team_events(business_id,actor_user_id,subject_user_id,previous_owner_id,action)
    values(p_business,auth.uid(),member_id,previous_owner,'owner_assigned');
  return true;
end;
$$;

create function public.list_business_staff(p_business uuid) returns table(user_id uuid,display_name text)
language sql security invoker set search_path = '' as $$ select * from private.list_business_staff(p_business) $$;
create function public.add_business_staff(p_business uuid,p_email text) returns boolean
language sql security invoker set search_path = '' as $$ select private.add_business_staff(p_business,p_email) $$;
create function public.remove_business_staff(p_business uuid,p_user uuid) returns boolean
language sql security invoker set search_path = '' as $$ select private.remove_business_staff(p_business,p_user) $$;
create function public.platform_assign_owner(p_business uuid,p_email text) returns boolean
language sql security invoker set search_path = '' as $$ select private.platform_assign_owner(p_business,p_email) $$;

revoke all on function private.consume_business_team_lookup(),private.initialize_business_ownership(),private.confirmed_team_user(text),private.require_business_owner(uuid),
  private.list_business_staff(uuid),private.add_business_staff(uuid,text),private.remove_business_staff(uuid,uuid),private.platform_assign_owner(uuid,text),
  public.list_business_staff(uuid),public.add_business_staff(uuid,text),public.remove_business_staff(uuid,uuid),public.platform_assign_owner(uuid,text)
  from public,anon,authenticated,service_role;
grant execute on function private.list_business_staff(uuid),private.add_business_staff(uuid,text),private.remove_business_staff(uuid,uuid),private.platform_assign_owner(uuid,text),
  public.list_business_staff(uuid),public.add_business_staff(uuid,text),public.remove_business_staff(uuid,uuid),public.platform_assign_owner(uuid,text) to authenticated;

create or replace function private.platform_publish_business(p_business uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare onboarding private.business_onboarding%rowtype;
begin
  perform private.require_platform_onboarding_admin();
  perform 1 from public.businesses where id = p_business and is_active for update;
  if not found then raise exception using errcode = 'PT404', message = 'draft_unavailable'; end if;
  select * into onboarding from private.business_onboarding where business_id = p_business for update;
  if not found then raise exception using errcode = 'PT404', message = 'draft_unavailable'; end if;
  if onboarding.published_at is not null then return; end if;
  if not exists (select 1 from public.business_memberships m join auth.users u on u.id = m.user_id
    where m.business_id = p_business and m.user_id = (select owner_user_id from private.business_ownership where business_id = p_business) and m.role = 'admin'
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

commit;
