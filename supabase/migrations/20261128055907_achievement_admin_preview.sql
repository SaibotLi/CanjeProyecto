begin;

create or replace function private.achievement_profile(p_business uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  caller uuid := auth.uid(); b public.businesses; cfg jsonb; active boolean; admin_preview boolean;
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
  admin_preview := b.is_active and private.is_business_admin(p_business);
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
  -- An admin may try cosmetics without manufacturing economic activity.
  -- Membership is rechecked on every read/equip; revocation removes preview.
  if admin_preview then unlocked := '["first","regular","quiet"]'::jsonb; end if;
  select * into equipped from public.achievement_equipment where business_id=p_business and user_id=caller;
  return jsonb_build_object('admin_preview',admin_preview,'enabled',active,'settings',cfg,'visits',visits,'quiet_visits',quiet_visits,'unlocked',unlocked,
    'title',case when (active or admin_preview) and unlocked ? equipped.title then equipped.title else null end,
    'frame',case when (active or admin_preview) and unlocked ? equipped.frame then equipped.frame else null end);
end;
$$;

commit;
