-- Rebalance future loyalty rewards, never rewrite economic history.
begin;
-- Preserve the agreed purchase conversion; do not toggle the program.
update public.loyalty_settings s set currency_per_point=100.00
from public.businesses b where b.id=s.business_id and b.slug='valhalla-space' and s.currency_per_point<>100.00;
alter table public.achievement_settings alter column first_bonus set default 35;
alter table public.achievement_settings alter column regular_bonus set default 50;
alter table public.achievement_settings alter column quiet_bonus set default 60;
update public.achievement_settings s set first_bonus=35, regular_bonus=50, quiet_bonus=60
from public.businesses b where b.id=s.business_id and b.slug='valhalla-space';

alter table public.loyalty_ranking_settings alter column monthly_top1_points set default 500;
alter table public.loyalty_ranking_settings alter column monthly_top2_points set default 250;
alter table public.loyalty_ranking_settings alter column monthly_top3_points set default 120;
alter table public.loyalty_ranking_settings alter column weekly_top1_points set default 150;
alter table public.loyalty_ranking_settings alter column weekly_top2_points set default 75;
alter table public.loyalty_ranking_settings alter column weekly_top3_points set default 40;
insert into public.loyalty_ranking_settings (business_id, monthly_top1_points, monthly_top2_points, monthly_top3_points, weekly_top1_points, weekly_top2_points, weekly_top3_points, monthly_prize_note, weekly_prize_note)
select id,500,250,120,150,75,40,'Top 1: 500 PTS | Top 2: 250 PTS | Top 3: 120 PTS','Top 1: 150 PTS | Top 2: 75 PTS | Top 3: 40 PTS'
from public.businesses where slug='valhalla-space'
on conflict (business_id) do update set monthly_top1_points=excluded.monthly_top1_points, monthly_top2_points=excluded.monthly_top2_points, monthly_top3_points=excluded.monthly_top3_points, weekly_top1_points=excluded.weekly_top1_points, weekly_top2_points=excluded.weekly_top2_points, weekly_top3_points=excluded.weekly_top3_points, monthly_prize_note=excluded.monthly_prize_note, weekly_prize_note=excluded.weekly_prize_note;

-- Retire previous offers; their IDs and issued voucher snapshots stay intact.
-- Stable IDs make this migration rerunnable without creating duplicates.
update public.reward_offers o set is_active=false
from public.businesses b where b.id=o.business_id and b.slug='valhalla-space'
and o.id not in ('a9210000-0000-4000-8000-000000000001','a9210000-0000-4000-8000-000000000002','a9210000-0000-4000-8000-000000000003','a9210000-0000-4000-8000-000000000004','a9210000-0000-4000-8000-000000000005','a9210000-0000-4000-8000-000000000006','a9210000-0000-4000-8000-000000000007','a9210000-0000-4000-8000-000000000008')
and o.is_active;

insert into public.reward_offers (id,business_id,title,description,reward_type,points_cost,discount_amount,display_order,is_active)
select v.id::uuid,b.id,v.title,v.description,v.reward_type,v.points_cost,null,v.display_order,true
from public.businesses b cross join (values
 ('a9210000-0000-4000-8000-000000000001','Agua mineral o Soda gratis','Una botella de agua mineral o soda sin cargo.','free_item',150,10),
 ('a9210000-0000-4000-8000-000000000002','50% OFF en Brahma en Lata','Pagás la mitad del precio vigente de una Brahma en lata en barra.','points_and_cash',200,20),
 ('a9210000-0000-4000-8000-000000000003','Shot de la casa','Un shot de la casa sin cargo.','free_item',300,30),
 ('a9210000-0000-4000-8000-000000000004','50% OFF en Fernet Branca o Gin Tonic','Pagás la mitad del precio vigente de una bebida elegida en barra.','points_and_cash',400,40),
 ('a9210000-0000-4000-8000-000000000005','2x1 en Cerveza Tirada','Dos cervezas tiradas al precio de una.','bogo',550,50),
 ('a9210000-0000-4000-8000-000000000006','Cerveza Tirada o Brahma Botella gratis','Una cerveza tirada o una Brahma botella sin cargo.','free_item',750,60),
 ('a9210000-0000-4000-8000-000000000007','Fernet Branca, Aperitivo o Gin Tonic gratis','Una bebida a elección entre estas tres opciones sin cargo.','free_item',950,70),
 ('a9210000-0000-4000-8000-000000000008','Ronda Valhalla: 2 Fernets o 2 Gin Tonics','Dos Fernets o dos Gin Tonics sin cargo.','free_item',1800,80)
) v(id,title,description,reward_type,points_cost,display_order)
where b.slug='valhalla-space'
on conflict (id) do nothing;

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
    ('founder_vip', 'manual', 1, 0, true, true);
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

create or replace function private.save_achievement_settings(p_business uuid, p_settings jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  days integer[]; selected_ids text[];
  fb integer := coalesce((p_settings->>'first_bonus')::integer, 35);
  rb integer := coalesce((p_settings->>'regular_bonus')::integer, 50);
  qb integer := coalesce((p_settings->>'quiet_bonus')::integer, 60);
begin
  perform private.reward_user();
  perform 1 from public.business_memberships m join public.businesses b on b.id = m.business_id
    where m.business_id = p_business and m.user_id = auth.uid() and m.role = 'admin' and b.is_active for share of m,b;
  if not found then raise exception using errcode = 'PT403', message = 'business_admin_required'; end if;
  if jsonb_typeof(p_settings->'enabled') is distinct from 'boolean' or jsonb_typeof(p_settings->'quiet_days') is distinct from 'array' then
    raise exception using errcode = 'PT400', message = 'invalid_settings';
  end if;
  if fb not between 0 and 500 or rb not between 0 and 500 or qb not between 0 and 500 then
    raise exception using errcode = 'PT400', message = 'invalid_bonus_range';
  end if;
  if (p_settings->>'enabled')::boolean and not exists(select 1 from public.business_entitlements e where e.business_id = p_business and e.loyalty_enabled) then
    raise exception using errcode = 'PT403', message = 'loyalty_required_for_progress';
  end if;
  select array_agg(value::integer) into days from jsonb_array_elements_text(p_settings->'quiet_days');
  if cardinality(days) <> (select count(distinct d) from unnest(days) d) then
    raise exception using errcode = 'PT400', message = 'duplicate_weekday';
  end if;
  if p_settings ? 'active_ids' then
    if jsonb_typeof(p_settings->'active_ids') is distinct from 'array' then
      raise exception using errcode = 'PT400', message = 'invalid_achievement_ids';
    end if;
    select coalesce(array_agg(value), array[]::text[]) into selected_ids from jsonb_array_elements_text(p_settings->'active_ids');
  else
    select active_ids into selected_ids from public.achievement_settings where business_id = p_business;
    selected_ids := coalesce(selected_ids, array(select id from private.achievement_catalog() where recommended));
  end if;
  if cardinality(selected_ids) <> (select count(distinct v) from unnest(selected_ids) v)
     or exists(select 1 from unnest(selected_ids) v where not exists(select 1 from private.achievement_catalog() c where c.id = v)) then
    raise exception using errcode = 'PT400', message = 'invalid_achievement_ids';
  end if;
  insert into public.achievement_settings as s (business_id, enabled, first_goal, regular_goal, quiet_goal, quiet_days, quiet_start, quiet_end, first_bonus, regular_bonus, quiet_bonus, active_ids)
  values (p_business, (p_settings->>'enabled')::boolean, (p_settings->>'first_goal')::integer, (p_settings->>'regular_goal')::integer, (p_settings->>'quiet_goal')::integer, days,
    (p_settings->>'quiet_start')::integer, (p_settings->>'quiet_end')::integer, fb, rb, qb, selected_ids)
  on conflict (business_id) do update set enabled = excluded.enabled, first_goal = excluded.first_goal, regular_goal = excluded.regular_goal,
    quiet_goal = excluded.quiet_goal, quiet_days = excluded.quiet_days, quiet_start = excluded.quiet_start, quiet_end = excluded.quiet_end,
    first_bonus = excluded.first_bonus, regular_bonus = excluded.regular_bonus, quiet_bonus = excluded.quiet_bonus, active_ids = excluded.active_ids;
  return private.achievement_profile(p_business);
end;
$$;

create or replace function private.get_business_ranking(p_business uuid, p_period text default 'monthly')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  caller uuid := private.reward_user();
  b public.businesses;
  s public.loyalty_ranking_settings;
  admin_access boolean;
  period_enabled boolean;
  current_snap jsonb := null;
  prev_snap jsonb := null;
  prev_awards jsonb := '[]'::jsonb;
  prev_key text;
  prev_closed boolean := false;
begin
  if p_period is null or p_period not in ('weekly', 'monthly') then
    raise exception using errcode = 'PT400', message = 'invalid_ranking_period';
  end if;
  select * into b from public.businesses where id = p_business and is_active;
  if not found then raise exception using errcode = 'PT403', message = 'business_unavailable'; end if;
  if not exists (select 1 from public.business_entitlements e join public.loyalty_settings ls on ls.business_id = e.business_id
    where e.business_id = p_business and e.loyalty_enabled and ls.points_enabled) then
    raise exception using errcode = 'PT403', message = 'loyalty_unavailable';
  end if;
  admin_access := private.is_business_admin(p_business);
  select * into s from public.loyalty_ranking_settings where business_id = p_business;
  if not found then
    s.business_id := p_business; s.enabled := true; s.monthly_enabled := true; s.weekly_enabled := true;
    s.monthly_top1_points := 500; s.monthly_top2_points := 250; s.monthly_top3_points := 120;
    s.weekly_top1_points := 150; s.weekly_top2_points := 75; s.weekly_top3_points := 40;
    s.monthly_prize_note := ''; s.weekly_prize_note := '';
  end if;
  period_enabled := case when p_period = 'weekly' then s.weekly_enabled else s.monthly_enabled end;
  if period_enabled and (s.enabled or admin_access) then
    current_snap := private.ranking_snapshot(p_business, b.timezone, p_period, 0, caller);
    if admin_access then
      prev_snap := private.ranking_snapshot(p_business, b.timezone, p_period, -1, caller);
      prev_key := prev_snap->>'period_key';
      prev_closed := private.ranking_period_closed(p_business, p_period, prev_key);
      -- Qualify the column and compare directly to the unambiguous parameter.
      select coalesce(jsonb_agg(jsonb_build_object(
        'rank', a.rank_position, 'points_awarded', a.points_awarded::text, 'created_at', a.created_at
      ) order by a.rank_position), '[]'::jsonb) into prev_awards
      from public.ranking_period_awards a
      where a.business_id = p_business and a.period_kind = p_period and a.period_key = prev_key;
    end if;
  end if;
  return jsonb_build_object(
    'business_id', p_business, 'enabled', s.enabled, 'is_admin', admin_access,
    'settings', jsonb_build_object(
      'enabled', s.enabled, 'monthly_enabled', s.monthly_enabled, 'weekly_enabled', s.weekly_enabled,
      'monthly_top1_points', s.monthly_top1_points, 'monthly_top2_points', s.monthly_top2_points, 'monthly_top3_points', s.monthly_top3_points,
      'weekly_top1_points', s.weekly_top1_points, 'weekly_top2_points', s.weekly_top2_points, 'weekly_top3_points', s.weekly_top3_points,
      'monthly_prize_note', s.monthly_prize_note, 'weekly_prize_note', s.weekly_prize_note
    ),
    'current', current_snap, 'previous', prev_snap, 'previous_awards', prev_awards, 'previous_closed', prev_closed
  );
end;
$$;

create or replace function private.save_ranking_settings(p_business uuid, p_settings jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  en boolean := coalesce((p_settings->>'enabled')::boolean, true);
  me boolean := coalesce((p_settings->>'monthly_enabled')::boolean, true);
  we boolean := coalesce((p_settings->>'weekly_enabled')::boolean, true);
  mt1 integer := coalesce((p_settings->>'monthly_top1_points')::integer, 500);
  mt2 integer := coalesce((p_settings->>'monthly_top2_points')::integer, 250);
  mt3 integer := coalesce((p_settings->>'monthly_top3_points')::integer, 120);
  wt1 integer := coalesce((p_settings->>'weekly_top1_points')::integer, 150);
  wt2 integer := coalesce((p_settings->>'weekly_top2_points')::integer, 75);
  wt3 integer := coalesce((p_settings->>'weekly_top3_points')::integer, 40);
  mn text := btrim(coalesce(p_settings->>'monthly_prize_note', ''));
  wn text := btrim(coalesce(p_settings->>'weekly_prize_note', ''));
begin
  perform private.reward_user();
  perform private.loyalty_operator(p_business, true, true);
  perform 1 from public.businesses b join public.business_entitlements e on e.business_id = b.id
    where b.id = p_business and b.is_active and e.loyalty_enabled for share of b, e;
  if not found then raise exception using errcode = 'PT403', message = 'loyalty_unavailable'; end if;

  if mt1 not between 0 and 50000 or mt2 not between 0 and 50000 or mt3 not between 0 and 50000
    or wt1 not between 0 and 20000 or wt2 not between 0 and 20000 or wt3 not between 0 and 20000
    or char_length(mn) > 160 or char_length(wn) > 160 then
    raise exception using errcode = 'PT400', message = 'invalid_ranking_settings';
  end if;

  insert into public.loyalty_ranking_settings (
    business_id, enabled, monthly_enabled, weekly_enabled,
    monthly_top1_points, monthly_top2_points, monthly_top3_points,
    weekly_top1_points, weekly_top2_points, weekly_top3_points,
    monthly_prize_note, weekly_prize_note
  ) values (
    p_business, en, me, we,
    mt1, mt2, mt3,
    wt1, wt2, wt3,
    mn, wn
  ) on conflict (business_id) do update set
    enabled = excluded.enabled,
    monthly_enabled = excluded.monthly_enabled,
    weekly_enabled = excluded.weekly_enabled,
    monthly_top1_points = excluded.monthly_top1_points,
    monthly_top2_points = excluded.monthly_top2_points,
    monthly_top3_points = excluded.monthly_top3_points,
    weekly_top1_points = excluded.weekly_top1_points,
    weekly_top2_points = excluded.weekly_top2_points,
    weekly_top3_points = excluded.weekly_top3_points,
    monthly_prize_note = excluded.monthly_prize_note,
    weekly_prize_note = excluded.weekly_prize_note;

  return private.get_business_ranking(p_business, 'monthly');
end;
$$;


notify pgrst, 'reload schema';
commit;
