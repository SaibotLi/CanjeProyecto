begin;
-- Initialize Valhalla's supplied Maps link once; never overwrite a later admin edit.
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'business_presentation' and column_name = 'google_maps_url') then
    alter table public.business_presentation add column google_maps_url text not null default '';
    update public.business_presentation p set google_maps_url = 'https://www.google.com/maps/place/Valhalla/@-31.8485262,-59.0296323,17z/data=!4m16!1m9!3m8!1s0x95b18155e39c4b79:0x7ec1300c48ae56e7!2sValhalla!8m2!3d-31.8485262!4d-59.0296323!9m1!1b1!16s%2Fg%2F11mst4qt1k!3m5!1s0x95b18155e39c4b79:0x7ec1300c48ae56e7!8m2!3d-31.8485262!4d-59.0296323!16s%2Fg%2F11mst4qt1k'
    from public.businesses b where p.business_id = b.id and b.slug = 'valhalla-space';
  end if;
end $$;
alter table public.business_presentation drop constraint if exists business_presentation_google_maps_url_check;
alter table public.business_presentation add constraint business_presentation_google_maps_url_check check (
  google_maps_url = '' or (
    length(google_maps_url) <= 2048
    and google_maps_url !~ '[[:space:][:cntrl:]]'
    and google_maps_url !~ U&'[\007F-\009F\00A0\1680\2000-\200A\2028\2029\202F\205F\3000\FEFF]'
    and strpos(google_maps_url, chr(92)) = 0
    and google_maps_url !~ '%($|[^0-9a-fA-F]|[0-9a-fA-F]($|[^0-9a-fA-F]))'
    and google_maps_url ~ '^https://((maps\.google\.com|maps\.app\.goo\.gl)([/?#]|$)|(www\.google\.com|goo\.gl)/maps([/?#]|$))'
    and google_maps_url !~ '(^|/)(\.{1,2}|%2[eE](%2[eE]|\.)?|\.%2[eE])(/|[?#]|$)'
  )
);
grant update (google_maps_url) on public.business_presentation to authenticated;

-- Catalog keys are stable across releases. Existing achievements and their claims are retained.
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
    ('quiet', 'quiet', 3, 80, false, true),
    ('first_redemption', 'redemptions', 1, 40, false, false),
    ('follow_ig', 'manual', 1, 40, false, false),
    ('story_mention', 'manual', 1, 100, false, false),
    ('rank_gold', 'visits', 20, 200, true, true),
    ('rank_platinum', 'visits', 35, 220, true, true),
    ('rank_emerald', 'visits', 50, 350, true, true),
    ('rank_diamond', 'visits', 75, 500, true, true);
$$;
revoke all on function private.achievement_catalog() from public, anon, authenticated, service_role;

alter table public.achievement_settings alter column regular_goal set default 5;
-- Keep existing configured thresholds and claims. Newly configured commerces default to five.
alter table public.achievement_settings add column if not exists active_ids text[] not null default
  array['account_verified','first','second_visit','three_visits','regular','ten_visits','streak_4_weeks','quiet','rank_gold','rank_platinum','rank_emerald','rank_diamond'];
alter table public.achievement_settings drop constraint if exists achievement_settings_active_ids_check;
alter table public.achievement_settings add constraint achievement_settings_active_ids_check check (
  active_ids <@ array['account_verified','first','second_visit','three_visits','regular','ten_visits','streak_4_weeks','quiet','first_redemption','follow_ig','story_mention','rank_gold','rank_platinum','rank_emerald','rank_diamond']
  and array_position(active_ids, null) is null
);
alter table public.achievement_point_claims drop constraint if exists achievement_point_claims_achievement_id_check;
alter table public.achievement_point_claims add constraint achievement_point_claims_achievement_id_check check (
  achievement_id in ('account_verified','first','second_visit','three_visits','regular','ten_visits','streak_4_weeks','quiet','first_redemption','follow_ig','story_mention','rank_gold','rank_platinum','rank_emerald','rank_diamond')
);
alter table public.achievement_equipment drop constraint if exists achievement_equipment_title_check;
alter table public.achievement_equipment add constraint achievement_equipment_title_check check (
  title in ('account_verified','first','second_visit','three_visits','regular','ten_visits','streak_4_weeks','quiet','first_redemption','follow_ig','story_mention','rank_gold','rank_platinum','rank_emerald','rank_diamond')
);
alter table public.achievement_equipment drop constraint if exists achievement_equipment_frame_check;
alter table public.achievement_equipment add constraint achievement_equipment_frame_check check (
  frame in ('first','quiet','regular','ten_visits','rank_gold','rank_platinum','rank_emerald','rank_diamond')
);

-- Grandfather already equipped legacy cosmetics so changing frames never removes
-- a previously retained Cobre/Aurora option. New customers unlock rank frames.
create table if not exists public.achievement_legacy_frames (
  business_id uuid not null references public.businesses(id) on update restrict on delete cascade,
  user_id uuid not null references public.profiles(id) on update restrict on delete cascade,
  frame_id text not null check (frame_id in ('first','quiet')),
  primary key (business_id,user_id,frame_id)
);
alter table public.achievement_legacy_frames enable row level security;
revoke all on public.achievement_legacy_frames from public, anon, authenticated, service_role;
insert into public.achievement_legacy_frames (business_id,user_id,frame_id)
  select e.business_id,e.user_id,e.frame from public.achievement_equipment e where e.frame in ('first','quiet')
  on conflict (business_id,user_id,frame_id) do nothing;

create table if not exists public.achievement_manual_awards (
  business_id uuid not null references public.businesses(id) on update restrict on delete restrict,
  customer_id uuid not null references public.profiles(id) on update restrict on delete restrict,
  achievement_id text not null check (achievement_id in ('follow_ig','story_mention')),
  actor_id uuid not null references public.profiles(id) on update restrict on delete restrict,
  created_at timestamptz not null default clock_timestamp(),
  primary key (business_id, customer_id, achievement_id),
  check (actor_id <> customer_id)
);
alter table public.achievement_manual_awards enable row level security;
revoke all on public.achievement_manual_awards from public, anon, authenticated, service_role;
drop trigger if exists achievement_manual_awards_immutable on public.achievement_manual_awards;
create trigger achievement_manual_awards_immutable before update or delete on public.achievement_manual_awards
  for each row execute function private.prevent_economic_mutation();
drop trigger if exists achievement_manual_awards_no_truncate on public.achievement_manual_awards;
create trigger achievement_manual_awards_no_truncate before truncate on public.achievement_manual_awards
  for each statement execute function private.prevent_economic_mutation();

-- Reusable purchase-only projection. No direct access to the ledger is granted.
create or replace function private.achievement_purchase_times(p_business uuid, p_customer uuid, p_timezone text)
returns table (local_time timestamp without time zone)
language sql stable security invoker set search_path = '' as $$
  select t.created_at at time zone p_timezone
  from public.point_transactions t
  where t.business_id = p_business and t.customer_id = p_customer and t.entry_type = 'credit'
    and not exists (select 1 from public.point_transactions r where r.business_id = p_business and r.reverses_id = t.id)
$$;
revoke all on function private.achievement_purchase_times(uuid, uuid, text) from public, anon, authenticated, service_role;

-- All progress is derived server-side from real local purchase dates and delivered vouchers.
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
  -- Preserve existing legacy frames, without introducing more non-rank frames.
  frames := frames || coalesce((select jsonb_agg(l.frame_id) from public.achievement_legacy_frames l
    where l.business_id = p_business and l.user_id = caller and unlocked ? l.frame_id), '[]'::jsonb);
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

create or replace function private.equip_achievement(p_business uuid, p_title text, p_frame text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare state jsonb;
begin
  perform 1 from public.achievement_settings where business_id = p_business for share;
  state := private.achievement_profile(p_business);
  if (p_title is not null and not (state->'unlocked' ? p_title))
     or (p_frame is not null and not (state->'frame_unlocked' ? p_frame)) then
    raise exception using errcode = 'PT403', message = 'reward_locked';
  end if;
  insert into public.achievement_equipment(business_id,user_id,title,frame)
    values(p_business,auth.uid(),p_title,p_frame)
  on conflict(business_id,user_id) do update set title=excluded.title,frame=excluded.frame;
  return private.achievement_profile(p_business);
end;
$$;

create or replace function private.save_achievement_settings(p_business uuid, p_settings jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  days integer[]; selected_ids text[];
  fb integer := coalesce((p_settings->>'first_bonus')::integer, 50);
  rb integer := coalesce((p_settings->>'regular_bonus')::integer, 100);
  qb integer := coalesce((p_settings->>'quiet_bonus')::integer, 80);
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

create or replace function private.claim_achievement_bonus(p_business uuid, p_achievement text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare caller uuid := private.reward_user(); state jsonb; bonus integer;
begin
  select c.bonus into bonus from private.achievement_catalog() c where c.id = p_achievement;
  if not found then raise exception using errcode = 'PT400', message = 'invalid_achievement'; end if;
  perform 1 from public.businesses b join public.business_entitlements e on e.business_id = b.id
    join public.loyalty_settings ls on ls.business_id = b.id
    where b.id = p_business and b.is_active and e.loyalty_enabled and ls.points_enabled for share of b, e, ls;
  if not found then raise exception using errcode = 'PT403', message = 'loyalty_unavailable'; end if;
  perform 1 from public.achievement_settings where business_id = p_business for share;
  perform 1 from public.profiles where id = caller for update;
  state := private.achievement_profile(p_business);
  if not (state->>'enabled')::boolean or (state->>'visits')::bigint < 1 or not (state->'real_unlocked' ? p_achievement) then
    raise exception using errcode = 'PT403', message = 'achievement_not_unlocked';
  end if;
  bonus := case p_achievement when 'first' then (state->'settings'->>'first_bonus')::integer
    when 'regular' then (state->'settings'->>'regular_bonus')::integer when 'quiet' then (state->'settings'->>'quiet_bonus')::integer else bonus end;
  if bonus is null or bonus not between 1 and 500 then raise exception using errcode = 'PT400', message = 'bonus_disabled'; end if;
  insert into public.achievement_point_claims (business_id, customer_id, achievement_id, points_awarded)
    values (p_business, caller, p_achievement, bonus) on conflict (business_id, customer_id, achievement_id) do nothing;
  return private.achievement_profile(p_business) || jsonb_build_object('balance', private.reward_balance(p_business, caller)::text);
end;
$$;

-- Manual social actions: one entry per achievement/customer/commerce for Phase 1.
-- The operator never issues points; the customer claims them under the normal rules.
create or replace function private.award_manual_achievement(p_business uuid, p_customer_code text, p_achievement text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare caller uuid := private.reward_user(); customer uuid; zone text; inserted boolean;
begin
  if p_achievement is null or p_achievement not in ('follow_ig','story_mention') then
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
create or replace function public.award_manual_achievement(target_business uuid, customer_code text, achievement_id text)
returns jsonb language sql volatile security invoker set search_path = '' as $$
  select private.award_manual_achievement($1, $2, $3)
$$;
revoke all on function private.award_manual_achievement(uuid,text,text), public.award_manual_achievement(uuid,text,text)
  from public, anon, authenticated, service_role;
grant execute on function private.award_manual_achievement(uuid,text,text), public.award_manual_achievement(uuid,text,text) to authenticated;
-- Preserve the established invoker wrappers and explicitly reassert their ACLs.
revoke all on function private.achievement_profile(uuid), public.achievement_profile(uuid),
  private.equip_achievement(uuid,text,text), public.equip_achievement(uuid,text,text),
  private.save_achievement_settings(uuid,jsonb), public.save_achievement_settings(uuid,jsonb),
  private.claim_achievement_bonus(uuid,text), public.claim_achievement_bonus(uuid,text)
  from public, anon, authenticated, service_role;
grant execute on function private.achievement_profile(uuid), public.achievement_profile(uuid),
  private.equip_achievement(uuid,text,text), public.equip_achievement(uuid,text,text),
  private.save_achievement_settings(uuid,jsonb), public.save_achievement_settings(uuid,jsonb),
  private.claim_achievement_bonus(uuid,text), public.claim_achievement_bonus(uuid,text) to authenticated;
notify pgrst, 'reload schema';
commit;
