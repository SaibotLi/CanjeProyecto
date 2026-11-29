-- Complete the collectible art catalog without modifying historical awards or balances.
begin;
create or replace function private.achievement_catalog()
returns table (id text, metric text, goal integer, bonus integer, has_frame boolean, recommended boolean)
language sql immutable security invoker set search_path = '' as $$
  values
    ('account_verified', 'visits', 1, 25, false, true),
    ('first', 'visits', 1, 50, true, true),
    ('second_visit', 'visits', 2, 80, true, true),
    ('three_visits', 'visits', 3, 90, true, true),
    ('regular', 'visits', 5, 100, true, true),
    ('ten_visits', 'visits', 10, 150, true, true),
    ('streak_4_weeks', 'weeks', 4, 180, true, true),
    ('quiet', 'quiet', 3, 80, true, true),
    ('first_redemption', 'redemptions', 1, 40, false, false),
    ('follow_ig', 'manual', 1, 40, true, false),
    ('story_mention', 'manual', 1, 100, true, false),
    ('rank_gold', 'visits', 20, 200, true, true),
    ('rank_platinum', 'visits', 35, 220, true, true),
    ('rank_emerald', 'visits', 50, 350, true, true),
    ('rank_diamond', 'visits', 75, 500, true, true),
    ('event_new_year', 'manual', 1, 100, true, true),
    ('event_christmas', 'manual', 1, 100, true, true),
    ('event_neon_night', 'manual', 1, 100, true, true),
    ('redemptions_3', 'redemptions', 3, 0, true, true),
    ('redemptions_5', 'redemptions', 5, 0, true, true),
    ('event_sakura', 'manual', 1, 0, true, true),
    ('event_halloween', 'manual', 1, 0, true, true),
    ('event_rubi', 'manual', 1, 0, true, true),
    ('rank_retro', 'visits', 15, 0, true, true),
    ('rank_cyber', 'visits', 30, 0, true, true),
    ('rank_imperial', 'visits', 40, 0, true, true),
    ('founder_vip', 'manual', 1, 0, true, true);
$$;
revoke all on function private.achievement_catalog() from public, anon, authenticated, service_role;
alter table public.achievement_settings drop constraint if exists achievement_settings_active_ids_check;
alter table public.achievement_settings add constraint achievement_settings_active_ids_check check (active_ids <@ array['account_verified','first','second_visit','three_visits','regular','ten_visits','streak_4_weeks','quiet','first_redemption','follow_ig','story_mention','rank_gold','rank_platinum','rank_emerald','rank_diamond','event_new_year','event_christmas','event_neon_night','redemptions_3','redemptions_5','event_sakura','event_halloween','event_rubi','rank_retro','rank_cyber','rank_imperial','founder_vip'] and array_position(active_ids,null) is null);
alter table public.achievement_equipment drop constraint if exists achievement_equipment_title_check;
alter table public.achievement_equipment add constraint achievement_equipment_title_check check (title in ('account_verified','first','second_visit','three_visits','regular','ten_visits','streak_4_weeks','quiet','first_redemption','follow_ig','story_mention','rank_gold','rank_platinum','rank_emerald','rank_diamond','event_new_year','event_christmas','event_neon_night','redemptions_3','redemptions_5','event_sakura','event_halloween','event_rubi','rank_retro','rank_cyber','rank_imperial','founder_vip'));
alter table public.achievement_equipment drop constraint if exists achievement_equipment_frame_check;
alter table public.achievement_equipment add constraint achievement_equipment_frame_check check (frame in ('first','second_visit','three_visits','regular','ten_visits','streak_4_weeks','quiet','follow_ig','story_mention','rank_gold','rank_platinum','rank_emerald','rank_diamond','event_new_year','event_christmas','event_neon_night','redemptions_3','redemptions_5','event_sakura','event_halloween','event_rubi','rank_retro','rank_cyber','rank_imperial','founder_vip'));
alter table public.achievement_manual_awards drop constraint if exists achievement_manual_awards_achievement_id_check;
alter table public.achievement_manual_awards add constraint achievement_manual_awards_achievement_id_check check (achievement_id in ('follow_ig','story_mention','event_new_year','event_christmas','event_neon_night','event_sakura','event_halloween','event_rubi','founder_vip'));
alter table public.achievement_point_claims drop constraint if exists achievement_point_claims_achievement_id_check;
alter table public.achievement_point_claims add constraint achievement_point_claims_achievement_id_check check (achievement_id in ('account_verified','first','second_visit','three_visits','regular','ten_visits','streak_4_weeks','quiet','first_redemption','follow_ig','story_mention','rank_gold','rank_platinum','rank_emerald','rank_diamond','event_new_year','event_christmas','event_neon_night','redemptions_3','redemptions_5','event_sakura','event_halloween','event_rubi','rank_retro','rank_cyber','rank_imperial','founder_vip'));

-- Enable only newly introduced recommended entries for already active programs.
-- Existing opt-outs and configured bonuses are preserved.
update public.achievement_settings s
set active_ids = s.active_ids || array(
  select c.id from private.achievement_catalog() c
  where c.id in ('redemptions_3','redemptions_5','event_sakura','event_halloween','event_rubi','rank_retro','rank_cyber','rank_imperial','founder_vip')
    and c.recommended and not (c.id = any(s.active_ids))
)
where s.enabled
  and exists (select 1 from public.businesses b where b.id = s.business_id and b.is_active)
  and exists (select 1 from public.business_entitlements e where e.business_id = s.business_id and e.loyalty_enabled);
create or replace function private.achievement_profile(p_business uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  caller uuid := private.reward_user(); b public.businesses; cfg jsonb; active boolean; admin_preview boolean;
  visits bigint := 0; quiet_visits bigint := 0; streak bigint := 0; redemptions bigint := 0;
  manual_ids jsonb := '[]'::jsonb; real_unlocked jsonb := '[]'::jsonb; unlocked jsonb := '[]'::jsonb;
  claimed_bonuses jsonb := '[]'::jsonb; claimed_bonus_points jsonb := '{}'::jsonb; frames jsonb := '[]'::jsonb; progress jsonb := '{}'::jsonb;
  equipped public.achievement_equipment; a record; current_progress bigint; current_goal integer;
  claims_enabled boolean;
  christmas_purchase boolean := false; new_year_purchase boolean := false; sakura_purchase boolean := false; halloween_purchase boolean := false; rubi_purchase boolean := false;
begin
  select * into b from public.businesses where id = p_business;
  if not found or (not b.is_active and not private.is_business_admin(p_business)) then
    raise exception using errcode = 'PT403', message = 'business_unavailable';
  end if;
  select to_jsonb(s) - 'business_id' into cfg from public.achievement_settings s where s.business_id = p_business;
  cfg := coalesce(cfg, '{"enabled":false,"first_goal":1,"regular_goal":5,"quiet_goal":3,"quiet_days":[1,2,3,4],"quiet_start":17,"quiet_end":20,"first_bonus":50,"regular_bonus":100,"quiet_bonus":80}'::jsonb
    || jsonb_build_object('active_ids', (select jsonb_agg(id) from private.achievement_catalog() where recommended)));
  active := b.is_active and (cfg->>'enabled')::boolean and exists(select 1 from public.business_entitlements e where e.business_id = p_business and e.loyalty_enabled);
  claims_enabled := active and exists(select 1 from public.loyalty_settings s where s.business_id = p_business and s.points_enabled);
  admin_preview := b.is_active and private.is_business_admin(p_business);
  if active then
    with confirmed as materialized (select local_time from private.achievement_purchase_times(p_business, caller, b.timezone)),
    weeks as (select distinct date_trunc('week', local_time)::date as monday from confirmed),
    runs as (select monday - (row_number() over (order by monday)::integer * 7) as grp from weeks),
    lengths as (select count(*) as n from runs group by grp)
    select count(distinct local_time::date), count(distinct local_time::date) filter (
      where extract(dow from local_time)::integer in (select jsonb_array_elements_text(cfg->'quiet_days')::integer)
      and extract(hour from local_time) >= (cfg->>'quiet_start')::integer
      and extract(hour from local_time) < (cfg->>'quiet_end')::integer),
      coalesce((select max(n) from lengths), 0),
      coalesce(bool_or(extract(month from local_time) = 12 and extract(day from local_time) between 23 and 26), false),
      coalesce(bool_or((extract(month from local_time) = 12 and extract(day from local_time) between 30 and 31)
        or (extract(month from local_time) = 1 and extract(day from local_time) between 1 and 2)), false),
      coalesce(bool_or(extract(month from local_time) = 9 and extract(day from local_time) between 20 and 23), false),
      coalesce(bool_or((extract(month from local_time) = 10 and extract(day from local_time) between 29 and 31) or (extract(month from local_time) = 11 and extract(day from local_time) = 1)), false),
      coalesce(bool_or((extract(month from local_time) = 2 and extract(day from local_time) = 14) or (extract(month from local_time) = 7 and extract(day from local_time) = 20)), false)
    into visits, quiet_visits, streak, christmas_purchase, new_year_purchase, sakura_purchase, halloween_purchase, rubi_purchase from confirmed;
    select count(*) into redemptions from public.reward_redemptions r
      join public.reward_redemption_uses u on u.business_id = r.business_id and u.redemption_id = r.id
      where r.business_id = p_business and r.customer_id = caller;
    select coalesce(jsonb_agg(m.achievement_id), '[]'::jsonb) into manual_ids from public.achievement_manual_awards m
      where m.business_id = p_business and m.customer_id = caller;
  end if;
  select coalesce(jsonb_agg(c.achievement_id order by c.created_at), '[]'::jsonb),
    coalesce(jsonb_object_agg(c.achievement_id, c.points_awarded), '{}'::jsonb) into claimed_bonuses, claimed_bonus_points
    from public.achievement_point_claims c where c.business_id = p_business and c.customer_id = caller;
  select * into equipped from public.achievement_equipment where business_id = p_business and user_id = caller;
  for a in select * from private.achievement_catalog() loop
    current_goal := case a.id when 'first' then (cfg->>'first_goal')::integer
      when 'regular' then (cfg->>'regular_goal')::integer when 'quiet' then (cfg->>'quiet_goal')::integer else a.goal end;
    current_progress := case a.metric when 'weeks' then streak when 'quiet' then quiet_visits
      when 'redemptions' then redemptions when 'manual' then case
        when manual_ids ? a.id then 1
        when a.id = 'event_christmas' and christmas_purchase then 1
        when a.id = 'event_new_year' and new_year_purchase then 1
        when a.id = 'event_sakura' and sakura_purchase then 1
        when a.id = 'event_halloween' and halloween_purchase then 1
        when a.id = 'event_rubi' and rubi_purchase then 1
        else 0 end else visits end;
    progress := progress || jsonb_build_object(a.id, current_progress);
    -- Even account/QR/social rewards require a genuine purchase prior to claiming.
    if active and (cfg->'active_ids') ? a.id and visits >= 1 and current_progress >= current_goal then
      real_unlocked := real_unlocked || to_jsonb(a.id);
    end if;
    if (admin_preview and (cfg->'active_ids') ? a.id) or real_unlocked ? a.id then
      unlocked := unlocked || to_jsonb(a.id);
      if a.has_frame then frames := frames || to_jsonb(a.id); end if;
    end if;
  end loop;
  -- Preserve legacy cosmetics without duplicating IDs already unlocked by the catalog.
  frames := frames || coalesce((select jsonb_agg(l.frame_id) from public.achievement_legacy_frames l
    where l.business_id = p_business and l.user_id = caller and unlocked ? l.frame_id and not (frames ? l.frame_id)), '[]'::jsonb);
  return jsonb_build_object(
    'admin_preview', admin_preview, 'enabled', active, 'claims_enabled', claims_enabled,
    'balance', case when b.is_active and exists(select 1 from public.business_entitlements e where e.business_id = p_business and e.loyalty_enabled)
      then private.reward_balance(p_business, caller)::text else null end,
    'settings', cfg, 'visits', visits, 'quiet_visits', quiet_visits,
    'progress', progress, 'unlocked', unlocked, 'real_unlocked', real_unlocked, 'claimed_bonuses', claimed_bonuses,
    'claimed_bonus_points', claimed_bonus_points,
    'frame_unlocked', frames,
    'title', case when unlocked ? equipped.title then equipped.title else null end,
    'frame', case when frames ? equipped.frame then equipped.frame else null end
  );
end;
$$;
revoke all on function private.achievement_profile(uuid), public.achievement_profile(uuid) from public, anon, authenticated, service_role;
grant execute on function private.achievement_profile(uuid), public.achievement_profile(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;

