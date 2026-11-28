begin;

-- Per-commerce opt-in. No existing commercial or economic rows are updated.
create table public.achievement_settings (
  business_id uuid primary key references public.businesses(id) on update restrict on delete cascade,
  enabled boolean not null default false,
  first_goal integer not null default 1 check (first_goal between 1 and 365),
  regular_goal integer not null default 3 check (regular_goal between 1 and 365 and regular_goal >= first_goal),
  quiet_goal integer not null default 3 check (quiet_goal between 1 and 365),
  quiet_days integer[] not null default array[1,2,3,4]
    check (cardinality(quiet_days) between 1 and 7 and quiet_days <@ array[0,1,2,3,4,5,6] and array_position(quiet_days,null) is null),
  quiet_start integer not null default 17 check (quiet_start between 0 and 23),
  quiet_end integer not null default 20 check (quiet_end between 1 and 24 and quiet_end > quiet_start)
);
create table public.achievement_equipment (
  business_id uuid not null references public.businesses(id) on update restrict on delete cascade,
  user_id uuid not null references public.profiles(id) on update restrict on delete cascade,
  title text check (title in ('first','regular','quiet')),
  frame text check (frame in ('first','regular','quiet')),
  primary key (business_id,user_id)
);
alter table public.achievement_settings enable row level security;
alter table public.achievement_equipment enable row level security;
revoke all on public.achievement_settings, public.achievement_equipment from public,anon,authenticated,service_role;
grant select on public.achievement_settings, public.achievement_equipment to authenticated;
create policy achievement_settings_admin_read on public.achievement_settings for select to authenticated
  using (private.is_business_admin(business_id));
create policy achievement_equipment_self_read on public.achievement_equipment for select to authenticated
  using (user_id=(select auth.uid()));

-- Private, explicitly authenticated read of closed ledger. It returns only the
-- caller's aggregate; no transaction rows, customer ids or other users' data.
create function private.achievement_profile(p_business uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  caller uuid := auth.uid(); b public.businesses; cfg jsonb; active boolean;
  visits bigint := 0; quiet_visits bigint := 0; unlocked jsonb := '[]'::jsonb;
  equipped public.achievement_equipment;
begin
  if caller is null or not exists(select 1 from auth.users u where u.id=caller and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())) then
    raise exception using errcode='PT403',message='confirmed_identity_required';
  end if;
  select * into b from public.businesses where id=p_business;
  if not found or (not b.is_active and not private.is_business_admin(p_business)) then
    raise exception using errcode='PT403',message='business_unavailable';
  end if;
  select jsonb_build_object('enabled',s.enabled,'first_goal',s.first_goal,'regular_goal',s.regular_goal,'quiet_goal',s.quiet_goal,'quiet_days',s.quiet_days,'quiet_start',s.quiet_start,'quiet_end',s.quiet_end)
    into cfg from public.achievement_settings s where s.business_id=p_business;
  cfg := coalesce(cfg,'{"enabled":false,"first_goal":1,"regular_goal":3,"quiet_goal":3,"quiet_days":[1,2,3,4],"quiet_start":17,"quiet_end":20}'::jsonb);
  active := b.is_active and (cfg->>'enabled')::boolean and exists(select 1 from public.business_entitlements e where e.business_id=p_business and e.loyalty_enabled);
  if active then
    select count(distinct local_time::date), count(distinct local_time::date) filter (
      where extract(dow from local_time)::integer in (select jsonb_array_elements_text(cfg->'quiet_days')::integer)
      and extract(hour from local_time)>=(cfg->>'quiet_start')::integer
      and extract(hour from local_time)<(cfg->>'quiet_end')::integer)
    into visits,quiet_visits
    from (select t.created_at at time zone b.timezone as local_time
      from public.point_transactions t where t.business_id=p_business and t.customer_id=caller and t.entry_type='credit'
      and not exists(select 1 from public.point_transactions r where r.reverses_id=t.id and r.business_id=p_business)) confirmed;
    if visits >= (cfg->>'first_goal')::integer then unlocked:=unlocked||'"first"'::jsonb; end if;
    if visits >= (cfg->>'regular_goal')::integer then unlocked:=unlocked||'"regular"'::jsonb; end if;
    if quiet_visits >= (cfg->>'quiet_goal')::integer then unlocked:=unlocked||'"quiet"'::jsonb; end if;
  end if;
  select * into equipped from public.achievement_equipment where business_id=p_business and user_id=caller;
  return jsonb_build_object('enabled',active,'settings',cfg,'visits',visits,'quiet_visits',quiet_visits,'unlocked',unlocked,
    'title',case when active and unlocked ? equipped.title then equipped.title else null end,
    'frame',case when active and unlocked ? equipped.frame then equipped.frame else null end);
end;
$$;
revoke all on function private.achievement_profile(uuid) from public,anon,authenticated,service_role;
grant execute on function private.achievement_profile(uuid) to authenticated;
create function public.achievement_profile(target_business uuid)
returns jsonb language sql stable security invoker set search_path='' as $$select private.achievement_profile($1)$$;
revoke all on function public.achievement_profile(uuid) from public,anon,authenticated,service_role;
grant execute on function public.achievement_profile(uuid) to authenticated;

create function private.equip_achievement(p_business uuid,p_title text,p_frame text)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare state jsonb;
begin
  -- Lock current rules against a concurrent admin reconfiguration.
  perform 1 from public.achievement_settings where business_id=p_business for share;
  state:=private.achievement_profile(p_business);
  if (p_title is not null and not (state->'unlocked' ? p_title)) or (p_frame is not null and not (state->'unlocked' ? p_frame)) then
    raise exception using errcode='PT403',message='reward_locked';
  end if;
  insert into public.achievement_equipment(business_id,user_id,title,frame)
    values(p_business,auth.uid(),p_title,p_frame)
  on conflict(business_id,user_id) do update set title=excluded.title,frame=excluded.frame;
  return private.achievement_profile(p_business);
end;
$$;
revoke all on function private.equip_achievement(uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function private.equip_achievement(uuid,text,text) to authenticated;
create function public.equip_achievement(target_business uuid,selected_title text,selected_frame text)
returns jsonb language sql volatile security invoker set search_path='' as $$select private.equip_achievement($1,$2,$3)$$;
revoke all on function public.equip_achievement(uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.equip_achievement(uuid,text,text) to authenticated;

create function private.save_achievement_settings(p_business uuid,p_settings jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare days integer[];
begin
  perform private.achievement_profile(p_business); -- checks confirmed identity and business
  perform 1 from public.business_memberships m join public.businesses b on b.id=m.business_id
    where m.business_id=p_business and m.user_id=auth.uid() and m.role='admin' and b.is_active for share of m,b;
  if not found then
    raise exception using errcode='PT403',message='business_admin_required';
  end if;
  if jsonb_typeof(p_settings->'enabled') is distinct from 'boolean' or jsonb_typeof(p_settings->'quiet_days') is distinct from 'array' then
    raise exception using errcode='PT400',message='invalid_settings';
  end if;
  if (p_settings->>'enabled')::boolean and not exists(select 1 from public.business_entitlements e where e.business_id=p_business and e.loyalty_enabled) then
    raise exception using errcode='PT403',message='loyalty_required_for_progress';
  end if;
  select array_agg(value::integer) into days from jsonb_array_elements_text(p_settings->'quiet_days');
  if cardinality(days) <> (select count(distinct d) from unnest(days) d) then
    raise exception using errcode='PT400',message='duplicate_weekday';
  end if;
  insert into public.achievement_settings as s(business_id,enabled,first_goal,regular_goal,quiet_goal,quiet_days,quiet_start,quiet_end)
  values(p_business,(p_settings->>'enabled')::boolean,(p_settings->>'first_goal')::integer,(p_settings->>'regular_goal')::integer,
    (p_settings->>'quiet_goal')::integer,days,(p_settings->>'quiet_start')::integer,(p_settings->>'quiet_end')::integer)
  on conflict(business_id) do update set enabled=excluded.enabled,first_goal=excluded.first_goal,regular_goal=excluded.regular_goal,
    quiet_goal=excluded.quiet_goal,quiet_days=excluded.quiet_days,quiet_start=excluded.quiet_start,quiet_end=excluded.quiet_end;
  return private.achievement_profile(p_business);
end;
$$;
revoke all on function private.save_achievement_settings(uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function private.save_achievement_settings(uuid,jsonb) to authenticated;
create function public.save_achievement_settings(target_business uuid,settings jsonb)
returns jsonb language sql volatile security invoker set search_path='' as $$select private.save_achievement_settings($1,$2)$$;
revoke all on function public.save_achievement_settings(uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_achievement_settings(uuid,jsonb) to authenticated;

commit;
