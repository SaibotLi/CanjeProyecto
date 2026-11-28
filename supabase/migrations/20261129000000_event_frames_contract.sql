-- Cards: complete the seasonal-frame contract. Existing settings/claims are preserved.
-- Reassert the final catalog, even if earlier local migrations are reconciled in staging.
begin;

create or replace function private.achievement_catalog()
returns table (id text, metric text, goal integer, bonus integer, has_frame boolean, recommended boolean)
language sql immutable security invoker set search_path = '' as $$
  values
    ('account_verified', 'visits', 1, 25, false, true),
    ('first', 'visits', 1, 50, false, true),
    ('second_visit', 'visits', 2, 80, false, true),
    ('three_visits', 'visits', 3, 90, false, true),
    ('regular', 'visits', 5, 100, true, true),
    ('ten_visits', 'visits', 10, 150, true, true),
    ('streak_4_weeks', 'weeks', 4, 180, false, true),
    ('quiet', 'quiet', 3, 80, true, true),
    ('first_redemption', 'redemptions', 1, 40, false, false),
    ('follow_ig', 'manual', 1, 40, false, false),
    ('story_mention', 'manual', 1, 100, false, false),
    ('rank_gold', 'visits', 20, 200, true, true),
    ('rank_platinum', 'visits', 35, 220, true, true),
    ('rank_emerald', 'visits', 50, 350, true, true),
    ('rank_diamond', 'visits', 75, 500, true, true),
    ('event_new_year', 'manual', 1, 100, true, true),
    ('event_christmas', 'manual', 1, 100, true, true),
    ('event_neon_night', 'manual', 1, 100, true, true);
$$;
revoke all on function private.achievement_catalog() from public, anon, authenticated, service_role;

alter table public.achievement_settings drop constraint if exists achievement_settings_active_ids_check;
alter table public.achievement_settings add constraint achievement_settings_active_ids_check check (active_ids <@ array['account_verified','first','second_visit','three_visits','regular','ten_visits','streak_4_weeks','quiet','first_redemption','follow_ig','story_mention','rank_gold','rank_platinum','rank_emerald','rank_diamond','event_new_year','event_christmas','event_neon_night'] and array_position(active_ids,null) is null);
alter table public.achievement_point_claims drop constraint if exists achievement_point_claims_achievement_id_check;
alter table public.achievement_point_claims add constraint achievement_point_claims_achievement_id_check check (achievement_id in ('account_verified','first','second_visit','three_visits','regular','ten_visits','streak_4_weeks','quiet','first_redemption','follow_ig','story_mention','rank_gold','rank_platinum','rank_emerald','rank_diamond','event_new_year','event_christmas','event_neon_night'));
alter table public.achievement_equipment drop constraint if exists achievement_equipment_title_check;
alter table public.achievement_equipment add constraint achievement_equipment_title_check check (title in ('account_verified','first','second_visit','three_visits','regular','ten_visits','streak_4_weeks','quiet','first_redemption','follow_ig','story_mention','rank_gold','rank_platinum','rank_emerald','rank_diamond','event_new_year','event_christmas','event_neon_night'));
alter table public.achievement_equipment drop constraint if exists achievement_equipment_frame_check;
alter table public.achievement_equipment add constraint achievement_equipment_frame_check check (frame in ('first','quiet','regular','ten_visits','rank_gold','rank_platinum','rank_emerald','rank_diamond','event_new_year','event_christmas','event_neon_night'));
alter table public.achievement_manual_awards drop constraint if exists achievement_manual_awards_achievement_id_check;
alter table public.achievement_manual_awards add constraint achievement_manual_awards_achievement_id_check check (achievement_id in ('follow_ig','story_mention','event_new_year','event_christmas','event_neon_night'));
-- Existing businesses opt in through settings; new rows inherit the current recommendations.
alter table public.achievement_settings alter column active_ids set default array['account_verified','first','second_visit','three_visits','regular','ten_visits','streak_4_weeks','quiet','rank_gold','rank_platinum','rank_emerald','rank_diamond','event_new_year','event_christmas','event_neon_night'];

create or replace function private.achievement_profile(p_business uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  caller uuid := private.reward_user(); b public.businesses; cfg jsonb; active boolean; admin_preview boolean;
  visits bigint := 0; quiet_visits bigint := 0; streak bigint := 0; redemptions bigint := 0;
  manual_ids jsonb := '[]'::jsonb; real_unlocked jsonb := '[]'::jsonb; unlocked jsonb := '[]'::jsonb;
  claimed_bonuses jsonb := '[]'::jsonb; claimed_bonus_points jsonb := '{}'::jsonb; frames jsonb := '[]'::jsonb; progress jsonb := '{}'::jsonb;
  equipped public.achievement_equipment; a record; current_progress bigint; current_goal integer;
  claims_enabled boolean;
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
      coalesce((select max(n) from lengths), 0)
    into visits, quiet_visits, streak from confirmed;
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
      when 'redemptions' then redemptions when 'manual' then case when manual_ids ? a.id then 1 else 0 end else visits end;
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
    'admin_preview', admin_preview, 'enabled', active, 'claims_enabled', claims_enabled, 'settings', cfg, 'visits', visits, 'quiet_visits', quiet_visits,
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

create or replace function private.award_manual_achievement(p_business uuid, p_customer_code text, p_achievement text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare caller uuid := private.reward_user(); customer uuid; zone text; inserted boolean;
begin
  if p_achievement is null or not exists (select 1 from private.achievement_catalog() c where c.id = p_achievement and c.metric = 'manual') then
    raise exception using errcode = 'PT400', message = 'invalid_manual_achievement';
  end if;
  perform private.loyalty_operator(p_business, false, true);
  select b.timezone into zone from public.businesses b
    join public.business_entitlements e on e.business_id = b.id join public.loyalty_settings ls on ls.business_id = b.id
    where b.id = p_business and b.is_active and e.loyalty_enabled and ls.points_enabled for share of b,e,ls;
  if not found then raise exception using errcode = 'PT403', message = 'loyalty_unavailable'; end if;
  perform 1 from public.achievement_settings s where s.business_id = p_business and s.enabled and p_achievement = any(s.active_ids) for share;
  if not found then raise exception using errcode = 'PT403', message = 'achievement_disabled'; end if;
  select p.id into customer from public.profiles p join auth.users u on u.id = p.id
    where p.customer_code = private.normalize_customer_code(p_customer_code)
      and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until <= now()) for update of p;
  if customer is null then raise exception using errcode = 'PT404', message = 'customer_unavailable'; end if;
  if caller = customer then raise exception using errcode = 'PT403', message = 'self_award_forbidden'; end if;
  if not exists (select 1 from private.achievement_purchase_times(p_business, customer, zone)) then
    raise exception using errcode = 'PT403', message = 'purchase_required';
  end if;
  insert into public.achievement_manual_awards (business_id, customer_id, achievement_id, actor_id)
    values (p_business, customer, p_achievement, caller) on conflict (business_id, customer_id, achievement_id) do nothing;
  inserted := found;
  return jsonb_build_object('achievement_id', p_achievement, 'awarded', true, 'already_awarded', not inserted);
end;
$$;
revoke all on function private.award_manual_achievement(uuid,text,text), public.award_manual_achievement(uuid,text,text) from public, anon, authenticated, service_role;
grant execute on function private.award_manual_achievement(uuid,text,text), public.award_manual_achievement(uuid,text,text) to authenticated;

notify pgrst, 'reload schema';
commit;
