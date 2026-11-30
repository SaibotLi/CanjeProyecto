-- Permanent monthly rank cosmetics; independent of the points payout amount.
begin;
create table public.ranking_monthly_cosmetics (
 business_id uuid not null references public.businesses(id) on delete restrict,
 period_key text not null check (period_key ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
 period_kind text generated always as ('monthly'::text) stored,
 customer_id uuid not null references public.profiles(id) on delete restrict,
 rank_position integer not null check (rank_position between 1 and 3),
 primary key (business_id, period_key, rank_position),
 unique (business_id, period_key, customer_id),
 foreign key (business_id, period_kind, period_key) references public.ranking_period_closures(business_id, period_kind, period_key) on delete restrict
);
alter table public.ranking_monthly_cosmetics enable row level security;
revoke all on public.ranking_monthly_cosmetics from public, anon, authenticated, service_role;
create trigger ranking_monthly_cosmetics_immutable before update or delete on public.ranking_monthly_cosmetics
 for each row execute function private.prevent_economic_mutation();
create trigger ranking_monthly_cosmetics_no_truncate before truncate on public.ranking_monthly_cosmetics
 for each statement execute function private.prevent_economic_mutation();
alter table public.achievement_settings drop constraint if exists achievement_settings_active_ids_check;
alter table public.achievement_settings add constraint achievement_settings_active_ids_check check (active_ids <@ array['account_verified','first','second_visit','three_visits','regular','ten_visits','streak_4_weeks','quiet','first_redemption','follow_ig','story_mention','rank_gold','rank_platinum','rank_emerald','rank_diamond','event_new_year','event_christmas','event_neon_night','redemptions_3','redemptions_5','event_sakura','event_halloween','event_rubi','rank_retro','rank_cyber','rank_imperial','founder_vip','monthly_top_1','monthly_top_2','monthly_top_3'] and array_position(active_ids,null) is null);
alter table public.achievement_equipment drop constraint if exists achievement_equipment_title_check;
alter table public.achievement_equipment add constraint achievement_equipment_title_check check (title in ('account_verified','first','second_visit','three_visits','regular','ten_visits','streak_4_weeks','quiet','first_redemption','follow_ig','story_mention','rank_gold','rank_platinum','rank_emerald','rank_diamond','event_new_year','event_christmas','event_neon_night','redemptions_3','redemptions_5','event_sakura','event_halloween','event_rubi','rank_retro','rank_cyber','rank_imperial','founder_vip','monthly_top_1','monthly_top_2','monthly_top_3'));
alter table public.achievement_equipment drop constraint if exists achievement_equipment_frame_check;
alter table public.achievement_equipment add constraint achievement_equipment_frame_check check (frame in ('first','second_visit','three_visits','regular','ten_visits','streak_4_weeks','quiet','follow_ig','story_mention','rank_gold','rank_platinum','rank_emerald','rank_diamond','event_new_year','event_christmas','event_neon_night','redemptions_3','redemptions_5','event_sakura','event_halloween','event_rubi','rank_retro','rank_cyber','rank_imperial','founder_vip','monthly_top_1','monthly_top_2','monthly_top_3'));
create or replace function private.achievement_catalog()
returns table (id text, metric text, goal integer, bonus integer, has_frame boolean, recommended boolean)
language sql immutable security invoker set search_path = '' as $$
  values
    ('account_verified', 'visits', 1, 15, false, true),
    ('first', 'visits', 1, 35, true, true),
    ('second_visit', 'visits', 2, 40, true, true),
    ('three_visits', 'visits', 3, 0, true, true),
    ('regular', 'visits', 5, 50, true, true),
    ('ten_visits', 'visits', 10, 0, true, true),
    ('streak_4_weeks', 'weeks', 4, 75, true, true),
    ('quiet', 'quiet', 3, 60, true, true),
    ('first_redemption', 'redemptions', 1, 25, false, false),
    ('follow_ig', 'manual', 1, 20, true, false),
    ('story_mention', 'manual', 1, 60, true, false),
    ('rank_gold', 'visits', 20, 0, true, true),
    ('rank_platinum', 'visits', 35, 0, true, true),
    ('rank_emerald', 'visits', 50, 0, true, true),
    ('rank_diamond', 'visits', 75, 0, true, true),
    ('event_new_year', 'manual', 1, 0, true, true),
    ('event_christmas', 'manual', 1, 0, true, true),
    ('event_neon_night', 'manual', 1, 0, true, true),
    ('redemptions_3', 'redemptions', 3, 0, true, true),
    ('redemptions_5', 'redemptions', 5, 0, true, true),
    ('event_sakura', 'manual', 1, 0, true, true),
    ('event_halloween', 'manual', 1, 0, true, true),
    ('event_rubi', 'manual', 1, 0, true, true),
    ('rank_retro', 'visits', 15, 0, true, true),
    ('rank_cyber', 'visits', 30, 0, true, true),
    ('rank_imperial', 'visits', 40, 0, true, true),
    ('founder_vip', 'manual', 1, 0, true, true),
    ('monthly_top_1', 'ranking', 1, 0, true, true),
    ('monthly_top_2', 'ranking', 1, 0, true, true),
    ('monthly_top_3', 'ranking', 1, 0, true, true);
$$;
revoke all on function private.achievement_catalog() from public, anon, authenticated, service_role;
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
  cfg := coalesce(cfg, '{"enabled":false,"first_goal":1,"regular_goal":5,"quiet_goal":3,"quiet_days":[1,2,3,4],"quiet_start":17,"quiet_end":20,"first_bonus":35,"regular_bonus":50,"quiet_bonus":60}'::jsonb
    || jsonb_build_object('active_ids', (select jsonb_agg(id) from private.achievement_catalog() where recommended)));
  cfg := jsonb_set(cfg, '{active_ids}', (cfg->'active_ids') || coalesce((select jsonb_agg(id) from private.achievement_catalog() where metric='ranking' and not ((cfg->'active_ids') ? id)), '[]'::jsonb));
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
      when 'redemptions' then redemptions when 'ranking' then case when exists (select 1 from public.ranking_monthly_cosmetics m where m.business_id=p_business and m.customer_id=caller and m.rank_position=right(a.id,1)::integer) or exists (select 1 from public.ranking_period_awards r where r.business_id=p_business and r.customer_id=caller and r.period_kind='monthly' and r.rank_position=right(a.id,1)::integer) then 1 else 0 end when 'manual' then case
        when manual_ids ? a.id then 1
        when a.id = 'event_christmas' and christmas_purchase then 1
        when a.id = 'event_new_year' and new_year_purchase then 1
        when a.id = 'event_sakura' and sakura_purchase then 1
        when a.id = 'event_halloween' and halloween_purchase then 1
        when a.id = 'event_rubi' and rubi_purchase then 1
        else 0 end else visits end;
    progress := progress || jsonb_build_object(a.id, current_progress);
    -- Even account/QR/social rewards require a genuine purchase prior to claiming.
    if (a.metric = 'ranking' and b.is_active and exists(select 1 from public.business_entitlements e where e.business_id=p_business and e.loyalty_enabled) and current_progress >= current_goal) or (a.metric <> 'ranking' and active and (cfg->'active_ids') ? a.id and visits >= 1 and current_progress >= current_goal) then
      real_unlocked := real_unlocked || to_jsonb(a.id);
    end if;
    if (a.metric <> 'ranking' and admin_preview and (cfg->'active_ids') ? a.id) or real_unlocked ? a.id then
      unlocked := unlocked || to_jsonb(a.id);
      if a.has_frame then frames := frames || to_jsonb(a.id); end if;
    end if;
  end loop;
  -- Preserve legacy cosmetics without duplicating IDs already unlocked by the catalog.
  frames := frames || coalesce((select jsonb_agg(l.frame_id) from public.achievement_legacy_frames l
    where l.business_id = p_business and l.user_id = caller and unlocked ? l.frame_id and not (frames ? l.frame_id)), '[]'::jsonb);
  return jsonb_build_object(
    'admin_preview', admin_preview, 'enabled', active or (real_unlocked ?| array['monthly_top_1','monthly_top_2','monthly_top_3']), 'claims_enabled', claims_enabled,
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

create or replace function private.close_ranking_period(p_business uuid, p_period text, p_expected_key text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  caller uuid := private.reward_user();
  b public.businesses;
  s public.loyalty_ranking_settings;
  start_local timestamp;
  end_local timestamp;
  p_key text;
  awarded_count integer := 0;
begin
  if p_period is null or p_period not in ('weekly', 'monthly') or p_expected_key is null then
    raise exception using errcode = 'PT400', message = 'invalid_ranking_period';
  end if;
  perform private.loyalty_operator(p_business, true, true);
  select * into b from public.businesses where id = p_business and is_active for share;
  if not found then raise exception using errcode = 'PT403', message = 'business_unavailable'; end if;
  perform 1 from public.business_entitlements e join public.loyalty_settings ls on ls.business_id = e.business_id
    where e.business_id = p_business and e.loyalty_enabled and ls.points_enabled for share of e, ls;
  if not found then raise exception using errcode = 'PT403', message = 'loyalty_unavailable'; end if;
  select * into s from public.loyalty_ranking_settings where business_id = p_business for update;
  if not found or not s.enabled or (p_period = 'weekly' and not s.weekly_enabled)
    or (p_period = 'monthly' and not s.monthly_enabled) then
    raise exception using errcode = 'PT403', message = 'ranking_disabled';
  end if;

  if p_period = 'weekly' then
    end_local := date_trunc('week', now() at time zone b.timezone);
    start_local := end_local - interval '7 days';
    p_key := to_char(start_local, 'IYYY-"W"IW');
  else
    end_local := date_trunc('month', now() at time zone b.timezone);
    start_local := end_local - interval '1 month';
    p_key := to_char(start_local, 'YYYY-MM');
  end if;
  if p_expected_key <> p_key then
    raise exception using errcode = 'PT409', message = 'ranking_period_changed';
  end if;
  if private.ranking_period_closed(p_business, p_period, p_key) then
    return private.get_business_ranking(p_business, p_period) || jsonb_build_object('newly_awarded', 0);
  end if;

  insert into public.ranking_period_closures (business_id, period_kind, period_key, closed_by)
    values (p_business, p_period, p_key, caller);
  with ranked as materialized (select * from private.ranking_redemption_rows(p_business, b.timezone, start_local, end_local)),
  cosmetics as (
    insert into public.ranking_monthly_cosmetics(business_id, period_key, customer_id, rank_position)
      select p_business, p_key, r.customer_id, r.rank_pos from ranked r
      where p_period = 'monthly' and r.rank_pos <= 3 and r.customer_id <> caller
      on conflict do nothing
      returning rank_position
  ), prizes as (
    select r.customer_id, r.rank_pos,
      case when p_period = 'weekly' then (array[s.weekly_top1_points, s.weekly_top2_points, s.weekly_top3_points])[r.rank_pos]
           else (array[s.monthly_top1_points, s.monthly_top2_points, s.monthly_top3_points])[r.rank_pos] end as points
    from ranked r where r.rank_pos <= 3 and r.customer_id <> caller
  )
  insert into public.ranking_period_awards(business_id, customer_id, period_kind, period_key, rank_position, points_awarded, awarded_by)
    select p_business, p.customer_id, p_period, p_key, p.rank_pos, p.points, caller
    from prizes p where p.points > 0;
  get diagnostics awarded_count = row_count;
  return private.get_business_ranking(p_business, p_period) || jsonb_build_object('newly_awarded', awarded_count);
end;
$$;



notify pgrst, 'reload schema';
commit;
