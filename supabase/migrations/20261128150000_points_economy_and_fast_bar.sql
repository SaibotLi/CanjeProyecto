-- Points economy (1 pt / $100 ARS), 12-item multi-reward catalog, 1-tap voucher delivery,
-- achievement bonus points, and inverted 90s purchase claim QR for fast bar operations.
begin;

-- 1. Loyalty conversion default: 1 point per $100 ARS (anti-inflation configurable per business).
alter table public.loyalty_settings alter column currency_per_point set default 100.00;
update public.loyalty_settings s
set currency_per_point = 100.00
from public.businesses b
where b.id = s.business_id and b.slug = 'valhalla-space' and s.currency_per_point = 1000.00;

create function private.update_loyalty_rule(p_business uuid, p_currency_per_point jsonb, p_points_enabled boolean)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  divisor numeric := private.parse_paid_amount(p_currency_per_point);
  updated public.loyalty_settings;
begin
  perform private.reward_user();
  perform private.loyalty_operator(p_business, true, true);
  perform 1 from public.businesses b join public.business_entitlements e on e.business_id = b.id
    where b.id = p_business and b.is_active and e.loyalty_enabled for share of b, e;
  if not found then raise exception using errcode = 'PT403', message = 'loyalty_unavailable'; end if;
  if p_points_enabled is null or divisor < 1 or divisor > 100000 then
    raise exception using errcode = 'PT400', message = 'invalid_loyalty_rule';
  end if;
  insert into public.loyalty_settings (business_id, currency_per_point, points_enabled)
  values (p_business, divisor, p_points_enabled)
  on conflict (business_id) do update
    set currency_per_point = excluded.currency_per_point,
        points_enabled = excluded.points_enabled
  returning * into updated;
  return jsonb_build_object(
    'business_id', updated.business_id,
    'currency_per_point', updated.currency_per_point::text,
    'points_enabled', updated.points_enabled
  );
end;
$$;
create function public.update_loyalty_rule(business_id uuid, currency_per_point jsonb, points_enabled boolean)
returns jsonb language sql volatile security invoker set search_path = '' as $$
  select private.update_loyalty_rule($1, $2, $3);
$$;
revoke all on function private.update_loyalty_rule(uuid, jsonb, boolean), public.update_loyalty_rule(uuid, jsonb, boolean)
  from public, anon, authenticated, service_role;
grant execute on function private.update_loyalty_rule(uuid, jsonb, boolean), public.update_loyalty_rule(uuid, jsonb, boolean)
  to authenticated;

-- 2. Evolve reward_offers from single cash discount per business to full multi-reward catalog.
alter table public.reward_offers drop constraint if exists reward_offers_pkey;
alter table public.reward_offers add column if not exists id uuid not null default gen_random_uuid();
alter table public.reward_offers add primary key (id);
alter table public.reward_offers add constraint reward_offers_business_id_id_key unique (business_id, id);
alter table public.reward_offers add column if not exists title text not null default 'Descuento en tu próxima compra';
alter table public.reward_offers add column if not exists description text not null default '';
alter table public.reward_offers add column if not exists reward_type text not null default 'discount';
alter table public.reward_offers add column if not exists display_order integer not null default 0;
alter table public.reward_offers add column if not exists created_at timestamptz not null default now();
alter table public.reward_offers add column if not exists updated_at timestamptz not null default now();
alter table public.reward_offers alter column discount_amount drop not null;

do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.reward_offers'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%discount_amount%'
  loop
    execute format('alter table public.reward_offers drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.reward_offers add constraint reward_offers_title_check
  check (char_length(btrim(title)) between 1 and 120 and btrim(title) = title);
alter table public.reward_offers add constraint reward_offers_description_check
  check (char_length(description) <= 300);
alter table public.reward_offers add constraint reward_offers_type_check
  check (reward_type in ('free_item', 'points_and_cash', 'upgrade', 'bogo', 'experience', 'discount'));
alter table public.reward_offers add constraint reward_offers_discount_shape_check
  check (
    (reward_type = 'discount' and discount_amount is not null and discount_amount > 0 and discount_amount <= 1000000 and scale(discount_amount) <= 2)
    or (reward_type <> 'discount' and discount_amount is null)
  );
alter table public.reward_offers add constraint reward_offers_display_order_check
  check (display_order between 0 and 10000);

create index if not exists reward_offers_business_order_idx
  on public.reward_offers (business_id, display_order, points_cost, id);

create trigger reward_offers_set_updated_at before update on public.reward_offers
  for each row execute function private.set_updated_at();

-- Evolve reward_redemptions to snapshot reward metadata (preserving existing rows via defaults).
alter table public.reward_redemptions add column if not exists offer_id uuid;
alter table public.reward_redemptions add column if not exists reward_title text not null default 'Descuento en tu próxima compra';
alter table public.reward_redemptions add column if not exists reward_description text not null default '';
alter table public.reward_redemptions add column if not exists reward_type text not null default 'discount';
alter table public.reward_redemptions alter column discount_amount drop not null;

do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.reward_redemptions'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%discount_amount%'
  loop
    execute format('alter table public.reward_redemptions drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.reward_redemptions add constraint reward_redemptions_offer_fkey
  foreign key (business_id, offer_id) references public.reward_offers(business_id, id)
  on update restrict on delete restrict;
alter table public.reward_redemptions add constraint reward_redemptions_type_check
  check (reward_type in ('free_item', 'points_and_cash', 'upgrade', 'bogo', 'experience', 'discount'));
alter table public.reward_redemptions add constraint reward_redemptions_title_check
  check (char_length(btrim(reward_title)) between 1 and 120);
alter table public.reward_redemptions add constraint reward_redemptions_discount_shape_check
  check (
    (reward_type = 'discount' and discount_amount is not null and discount_amount > 0 and discount_amount <= 1000000 and scale(discount_amount) <= 2)
    or (reward_type <> 'discount' and discount_amount is null)
  );

-- Evolve reward_redemption_uses to allow 1-tap delivery without mandatory ticket/total for non-discount rewards.
alter table public.reward_redemption_uses alter column purchase_total drop not null;
alter table public.reward_redemption_uses alter column applied_discount drop not null;
alter table public.reward_redemption_uses alter column reference drop not null;

do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.reward_redemption_uses'::regclass and contype = 'c'
  loop
    execute format('alter table public.reward_redemption_uses drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.reward_redemption_uses add constraint reward_redemption_uses_money_shape_check
  check (
    (purchase_total is null and applied_discount is null)
    or (purchase_total > 0 and scale(purchase_total) <= 2
      and applied_discount > 0 and applied_discount <= purchase_total and scale(applied_discount) <= 2)
  );
alter table public.reward_redemption_uses add constraint reward_redemption_uses_reference_check
  check (reference is null or (char_length(reference) between 1 and 120 and btrim(reference) = reference));

-- Seed the 12 Valhalla Space rewards (and pause the legacy $1.000 / 40 PTS prototype offer).
update public.reward_offers o
set is_active = false
from public.businesses b
where b.id = o.business_id and b.slug = 'valhalla-space' and o.reward_type = 'discount' and o.points_cost = 40;

insert into public.reward_offers (business_id, title, description, reward_type, points_cost, discount_amount, display_order, is_active)
select b.id, v.title, v.description, v.reward_type, v.points_cost, null, v.display_order, true
from public.businesses b
join public.business_entitlements e on e.business_id = b.id
cross join (values
  ('Upgrade a vaso grande / doble medida', 'Pasá tu bebida a tamaño grande o doble medida en barra.', 'upgrade', 250, 10),
  ('50% OFF en Cerveza Tirada o Brahma Lata', 'Pagás la mitad en barra. Alcanzable en tus primeras visitas.', 'points_and_cash', 250, 20),
  ('Agua mineral o Soda gratis', 'Una botella de agua mineral o soda sin cargo.', 'free_item', 300, 30),
  ('Shot de la casa / chupito de bienvenida', 'Un shot de la casa servido en barra sin cargo.', 'free_item', 300, 40),
  ('50% OFF en Fernet Branca o Gin Tonic', 'Pagás solo la mitad en barra en tu clásico favorito.', 'points_and_cash', 400, 50),
  ('Gaseosa, Limonada o Jugo de naranja gratis', 'Bebida sin alcohol de la carta sin cargo.', 'free_item', 450, 60),
  ('2x1 en Cerveza Tirada', 'Llevás dos cervezas tiradas al precio de una.', 'bogo', 500, 70),
  ('Cerveza Tirada o Brahma Botella gratis', 'Una cerveza completa sin cargo en barra.', 'free_item', 750, 80),
  ('Pase VIP / Entrada sin fila + prioridad en barra', 'Acceso sin fila y atención prioritaria en la noche.', 'experience', 800, 90),
  ('Fernet Branca o Aperitivo gratis', 'Un vaso completo de Fernet Branca o aperitivo sin cargo.', 'free_item', 1000, 100),
  ('Gin Tonic o Trago de Autor gratis', 'Elegí tu Gin Tonic o trago especial de la casa sin cargo.', 'free_item', 1200, 110),
  ('"Ronda Valhalla": Botella de Vino o 2 Fernets', 'Combo especial para compartir con tu grupo.', 'free_item', 2000, 120)
) as v(title, description, reward_type, points_cost, display_order)
where b.slug = 'valhalla-space' and b.is_active and e.loyalty_enabled
  and not exists (select 1 from public.reward_offers existing where existing.business_id = b.id and existing.reward_type <> 'discount');

-- 3. Achievement bonus points (bounded & backed by real non-reversed purchases).
alter table public.achievement_settings add column if not exists first_bonus integer not null default 50
  check (first_bonus between 0 and 500);
alter table public.achievement_settings add column if not exists regular_bonus integer not null default 100
  check (regular_bonus between 0 and 500);
alter table public.achievement_settings add column if not exists quiet_bonus integer not null default 80
  check (quiet_bonus between 0 and 500);

insert into public.achievement_settings (business_id, enabled, first_goal, regular_goal, quiet_goal, first_bonus, regular_bonus, quiet_bonus)
select b.id, true, 1, 3, 3, 50, 100, 80
from public.businesses b join public.business_entitlements e on e.business_id = b.id
where b.slug = 'valhalla-space' and b.is_active and e.loyalty_enabled
on conflict (business_id) do update
  set first_bonus = excluded.first_bonus,
      regular_bonus = excluded.regular_bonus,
      quiet_bonus = excluded.quiet_bonus;

create table if not exists public.achievement_point_claims (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on update restrict on delete restrict,
  customer_id uuid not null references public.profiles(id) on update restrict on delete restrict,
  achievement_id text not null check (achievement_id in ('first', 'regular', 'quiet')),
  points_awarded bigint not null check (points_awarded > 0 and points_awarded <= 500),
  created_at timestamptz not null default clock_timestamp(),
  unique (business_id, customer_id, achievement_id)
);
alter table public.achievement_point_claims enable row level security;
revoke all on public.achievement_point_claims from public, anon, authenticated, service_role;

create trigger achievement_point_claims_immutable before update or delete on public.achievement_point_claims
  for each row execute function private.prevent_economic_mutation();
create trigger achievement_point_claims_no_truncate before truncate on public.achievement_point_claims
  for each statement execute function private.prevent_economic_mutation();

-- Unified balance projection: credits/reversals + claimed achievement bonuses - redeemed vouchers.
create or replace function private.reward_balance(p_business uuid, p_customer uuid)
returns numeric language sql stable security invoker set search_path = '' as $$
  select coalesce((select sum(points_delta) from public.point_transactions where business_id = p_business and customer_id = p_customer), 0)
       + coalesce((select sum(points_awarded) from public.achievement_point_claims where business_id = p_business and customer_id = p_customer), 0)
       - coalesce((select sum(points_cost) from public.reward_redemptions where business_id = p_business and customer_id = p_customer), 0)
$$;

-- Update achievement_profile, save_achievement_settings, and add claim_achievement_bonus.
create or replace function private.achievement_profile(p_business uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  caller uuid := auth.uid(); b public.businesses; cfg jsonb; active boolean; admin_preview boolean;
  visits bigint := 0; quiet_visits bigint := 0;
  real_unlocked jsonb := '[]'::jsonb; unlocked jsonb := '[]'::jsonb; claimed_bonuses jsonb := '[]'::jsonb;
  equipped public.achievement_equipment;
begin
  if caller is null or not exists(select 1 from auth.users u where u.id = caller and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until <= now())) then
    raise exception using errcode = 'PT403', message = 'confirmed_identity_required';
  end if;
  select * into b from public.businesses where id = p_business;
  if not found or (not b.is_active and not private.is_business_admin(p_business)) then
    raise exception using errcode = 'PT403', message = 'business_unavailable';
  end if;
  select jsonb_build_object(
    'enabled', s.enabled, 'first_goal', s.first_goal, 'regular_goal', s.regular_goal, 'quiet_goal', s.quiet_goal,
    'quiet_days', s.quiet_days, 'quiet_start', s.quiet_start, 'quiet_end', s.quiet_end,
    'first_bonus', s.first_bonus, 'regular_bonus', s.regular_bonus, 'quiet_bonus', s.quiet_bonus
  ) into cfg from public.achievement_settings s where s.business_id = p_business;
  cfg := coalesce(cfg, '{"enabled":false,"first_goal":1,"regular_goal":3,"quiet_goal":3,"quiet_days":[1,2,3,4],"quiet_start":17,"quiet_end":20,"first_bonus":50,"regular_bonus":100,"quiet_bonus":80}'::jsonb);
  active := b.is_active and (cfg->>'enabled')::boolean and exists(select 1 from public.business_entitlements e where e.business_id = p_business and e.loyalty_enabled);
  admin_preview := b.is_active and private.is_business_admin(p_business);
  if active then
    select count(distinct local_time::date), count(distinct local_time::date) filter (
      where extract(dow from local_time)::integer in (select jsonb_array_elements_text(cfg->'quiet_days')::integer)
      and extract(hour from local_time) >= (cfg->>'quiet_start')::integer
      and extract(hour from local_time) < (cfg->>'quiet_end')::integer)
    into visits, quiet_visits
    from (select t.created_at at time zone b.timezone as local_time
      from public.point_transactions t where t.business_id = p_business and t.customer_id = caller and t.entry_type = 'credit'
      and not exists(select 1 from public.point_transactions r where r.reverses_id = t.id and r.business_id = p_business)) confirmed;
    if visits >= (cfg->>'first_goal')::integer then real_unlocked := real_unlocked || '"first"'::jsonb; end if;
    if visits >= (cfg->>'regular_goal')::integer then real_unlocked := real_unlocked || '"regular"'::jsonb; end if;
    if quiet_visits >= (cfg->>'quiet_goal')::integer then real_unlocked := real_unlocked || '"quiet"'::jsonb; end if;
  end if;
  unlocked := case when admin_preview then '["first","regular","quiet"]'::jsonb else real_unlocked end;
  select coalesce(jsonb_agg(c.achievement_id order by c.created_at), '[]'::jsonb) into claimed_bonuses
    from public.achievement_point_claims c where c.business_id = p_business and c.customer_id = caller;
  select * into equipped from public.achievement_equipment where business_id = p_business and user_id = caller;
  return jsonb_build_object(
    'admin_preview', admin_preview, 'enabled', active, 'settings', cfg,
    'visits', visits, 'quiet_visits', quiet_visits,
    'unlocked', unlocked, 'real_unlocked', real_unlocked, 'claimed_bonuses', claimed_bonuses,
    'title', case when (active or admin_preview) and unlocked ? equipped.title then equipped.title else null end,
    'frame', case when (active or admin_preview) and unlocked ? equipped.frame then equipped.frame else null end
  );
end;
$$;

create or replace function private.save_achievement_settings(p_business uuid, p_settings jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  days integer[];
  fb integer := coalesce((p_settings->>'first_bonus')::integer, 50);
  rb integer := coalesce((p_settings->>'regular_bonus')::integer, 100);
  qb integer := coalesce((p_settings->>'quiet_bonus')::integer, 80);
begin
  perform private.achievement_profile(p_business);
  perform 1 from public.business_memberships m join public.businesses b on b.id = m.business_id
    where m.business_id = p_business and m.user_id = auth.uid() and m.role = 'admin' and b.is_active for share of m, b;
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
  insert into public.achievement_settings as s (
    business_id, enabled, first_goal, regular_goal, quiet_goal, quiet_days, quiet_start, quiet_end,
    first_bonus, regular_bonus, quiet_bonus
  ) values (
    p_business, (p_settings->>'enabled')::boolean,
    (p_settings->>'first_goal')::integer, (p_settings->>'regular_goal')::integer, (p_settings->>'quiet_goal')::integer,
    days, (p_settings->>'quiet_start')::integer, (p_settings->>'quiet_end')::integer,
    fb, rb, qb
  ) on conflict (business_id) do update set
    enabled = excluded.enabled, first_goal = excluded.first_goal, regular_goal = excluded.regular_goal,
    quiet_goal = excluded.quiet_goal, quiet_days = excluded.quiet_days, quiet_start = excluded.quiet_start,
    quiet_end = excluded.quiet_end, first_bonus = excluded.first_bonus, regular_bonus = excluded.regular_bonus,
    quiet_bonus = excluded.quiet_bonus;
  return private.achievement_profile(p_business);
end;
$$;

create function private.claim_achievement_bonus(p_business uuid, p_achievement text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  caller uuid := private.reward_user();
  state jsonb; bonus integer;
begin
  if p_achievement not in ('first', 'regular', 'quiet') then
    raise exception using errcode = 'PT400', message = 'invalid_achievement';
  end if;
  perform 1 from public.businesses b join public.business_entitlements e on e.business_id = b.id
    join public.loyalty_settings ls on ls.business_id = b.id
    where b.id = p_business and b.is_active and e.loyalty_enabled and ls.points_enabled for share of b, e, ls;
  if not found then raise exception using errcode = 'PT403', message = 'loyalty_unavailable'; end if;
  perform 1 from public.achievement_settings where business_id = p_business for share;
  perform 1 from public.profiles where id = caller for update;
  state := private.achievement_profile(p_business);
  if not (state->>'enabled')::boolean then
    raise exception using errcode = 'PT403', message = 'achievements_disabled';
  end if;
  -- Strictly require real purchase-backed unlock (never admin preview).
  if not ((state->'real_unlocked') ? p_achievement) then
    raise exception using errcode = 'PT403', message = 'achievement_not_unlocked';
  end if;
  bonus := case p_achievement
    when 'first' then (state->'settings'->>'first_bonus')::integer
    when 'regular' then (state->'settings'->>'regular_bonus')::integer
    else (state->'settings'->>'quiet_bonus')::integer
  end;
  if bonus is null or bonus <= 0 then
    raise exception using errcode = 'PT400', message = 'bonus_disabled';
  end if;
  insert into public.achievement_point_claims (business_id, customer_id, achievement_id, points_awarded)
  values (p_business, caller, p_achievement, bonus)
  on conflict (business_id, customer_id, achievement_id) do nothing;
  return private.achievement_profile(p_business) || jsonb_build_object('balance', private.reward_balance(p_business, caller)::text);
end;
$$;
create function public.claim_achievement_bonus(target_business uuid, achievement_id text)
returns jsonb language sql volatile security invoker set search_path = '' as $$
  select private.claim_achievement_bonus($1, $2);
$$;
revoke all on function private.claim_achievement_bonus(uuid, text), public.claim_achievement_bonus(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function private.claim_achievement_bonus(uuid, text), public.claim_achievement_bonus(uuid, text)
  to authenticated;

-- 4. Updated reward RPCs (multi-offer catalog, 1-tap non-discount validation, admin CRUD).
create or replace function private.reward_receipt(p_id uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id,
    'business_id', r.business_id,
    'offer_id', r.offer_id,
    'reward_title', r.reward_title,
    'reward_description', r.reward_description,
    'reward_type', r.reward_type,
    'points_cost', r.points_cost::text,
    'discount_amount', r.discount_amount::text,
    'created_at', r.created_at,
    'status', case when u.redemption_id is null then 'available' else 'used' end,
    'used_at', u.created_at,
    'applied_discount', u.applied_discount::text
  )
  from public.reward_redemptions r
  left join public.reward_redemption_uses u on u.redemption_id = r.id
  where r.id = p_id
$$;

create or replace function private.my_rewards(p_business uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  caller uuid := private.reward_user();
  enabled_flag boolean := false;
  divisor numeric := 100;
  offers jsonb;
  vouchers jsonb;
begin
  select (b.is_active and e.loyalty_enabled and coalesce(s.points_enabled, false)), coalesce(s.currency_per_point, 100)
    into enabled_flag, divisor
  from public.businesses b
  left join public.business_entitlements e on e.business_id = b.id
  left join public.loyalty_settings s on s.business_id = b.id
  where b.id = p_business;
  if not found then raise exception using errcode = 'PT404', message = 'business_not_found'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', o.id,
    'title', o.title,
    'description', o.description,
    'reward_type', o.reward_type,
    'points_cost', o.points_cost::text,
    'discount_amount', o.discount_amount::text,
    'display_order', o.display_order,
    'enabled', o.is_active and enabled_flag
  ) order by o.display_order asc, o.points_cost asc, o.id asc), '[]'::jsonb) into offers
  from public.reward_offers o
  where o.business_id = p_business and o.is_active;

  select coalesce(jsonb_agg(private.reward_receipt(r.id) order by r.created_at desc, r.id desc), '[]'::jsonb) into vouchers
  from public.reward_redemptions r
  where r.business_id = p_business and r.customer_id = caller;

  return jsonb_build_object(
    'business_id', p_business,
    'balance', private.reward_balance(p_business, caller)::text,
    'points_enabled', enabled_flag,
    'currency_per_point', divisor::text,
    'offers', offers,
    'vouchers', vouchers
  );
end;
$$;

drop function if exists public.claim_reward(uuid, uuid);
drop function if exists private.claim_reward(uuid, uuid);
create function private.claim_reward(p_business uuid, p_request uuid, p_offer uuid default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  caller uuid := private.reward_user();
  offer public.reward_offers;
  existing public.reward_redemptions;
  result_id uuid;
begin
  if p_request is null then raise exception using errcode = 'PT400', message = 'request_id_required'; end if;
  perform 1 from public.businesses where id = p_business for share;
  perform 1 from public.business_entitlements where business_id = p_business for share;
  perform 1 from public.loyalty_settings where business_id = p_business for share;
  if p_offer is not null then
    select * into offer from public.reward_offers where business_id = p_business and id = p_offer for share;
  else
    select * into offer from public.reward_offers where business_id = p_business and is_active order by display_order asc, points_cost asc, id asc limit 1 for share;
  end if;
  perform 1 from public.profiles where id = caller for update;
  select * into existing from public.reward_redemptions where business_id = p_business and customer_id = caller and request_id = p_request;
  if found then
    if p_offer is not null and existing.offer_id is distinct from p_offer then
      raise exception using errcode = 'PT409', message = 'idempotency_conflict';
    end if;
    return private.reward_receipt(existing.id);
  end if;
  if offer.id is null or not offer.is_active or not exists(
    select 1 from public.businesses b join public.business_entitlements e on e.business_id = b.id
    join public.loyalty_settings s on s.business_id = b.id
    where b.id = p_business and b.is_active and e.loyalty_enabled and s.points_enabled
  ) then
    raise exception using errcode = 'PT403', message = 'redemption_unavailable';
  end if;
  if private.reward_balance(p_business, caller) < offer.points_cost then
    raise exception using errcode = 'PT409', message = 'insufficient_points';
  end if;
  insert into public.reward_redemptions (
    business_id, customer_id, request_id, offer_id, reward_title, reward_description, reward_type, points_cost, discount_amount
  ) values (
    p_business, caller, p_request, offer.id, offer.title, offer.description, offer.reward_type, offer.points_cost, offer.discount_amount
  ) returning id into result_id;
  return private.reward_receipt(result_id);
end;
$$;
create function public.claim_reward(business_id uuid, request_id uuid, offer_id uuid default null)
returns jsonb language sql volatile security invoker set search_path = '' as $$
  select private.claim_reward($1, $2, $3);
$$;
revoke all on function private.claim_reward(uuid, uuid, uuid), public.claim_reward(uuid, uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function private.claim_reward(uuid, uuid, uuid), public.claim_reward(uuid, uuid, uuid)
  to authenticated;

drop function if exists public.use_reward_voucher(uuid, uuid, uuid, jsonb, text);
drop function if exists private.use_reward_voucher(uuid, uuid, uuid, jsonb, text);
create function private.use_reward_voucher(
  p_business uuid, p_voucher uuid, p_request uuid, p_total jsonb default null, p_reference text default null
)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  caller uuid := private.reward_user();
  original public.reward_redemptions;
  prior public.reward_redemption_uses;
  total numeric := null;
  applied numeric := null;
  ref text := nullif(btrim(coalesce(p_reference, '')), '');
begin
  perform private.loyalty_operator(p_business, false, true);
  perform 1 from public.businesses where id = p_business and is_active for share;
  if not found then raise exception using errcode = 'PT403', message = 'business_inactive'; end if;
  if p_request is null or (ref is not null and char_length(ref) > 120) then
    raise exception using errcode = 'PT400', message = 'invalid_reference_or_request';
  end if;
  select * into original from public.reward_redemptions where id = p_voucher and business_id = p_business for update;
  if not found then raise exception using errcode = 'PT404', message = 'voucher_not_found'; end if;
  if original.customer_id = caller then raise exception using errcode = 'PT403', message = 'self_validation_forbidden'; end if;

  if original.reward_type = 'discount' then
    total := private.parse_paid_amount(p_total);
    applied := least(total, original.discount_amount);
  elsif p_total is not null and pg_catalog.jsonb_typeof(p_total) <> 'null' then
    total := private.parse_paid_amount(p_total);
    applied := null;
    -- Non-discount rewards don't record an applied cash discount; keep purchase_total null so shape check holds.
    total := null;
  end if;

  select * into prior from public.reward_redemption_uses where business_id = p_business and request_id = p_request;
  if found then
    if prior.redemption_id <> p_voucher or prior.actor_id <> caller
      or prior.purchase_total is distinct from total or prior.reference is distinct from ref then
      raise exception using errcode = 'PT409', message = 'idempotency_conflict';
    end if;
    return private.reward_receipt(p_voucher);
  end if;
  if exists(select 1 from public.reward_redemption_uses where redemption_id = p_voucher) then
    raise exception using errcode = 'PT409', message = 'voucher_already_used';
  end if;
  insert into public.reward_redemption_uses (redemption_id, business_id, actor_id, request_id, purchase_total, applied_discount, reference)
  values (p_voucher, p_business, caller, p_request, total, applied, ref);
  return private.reward_receipt(p_voucher);
end;
$$;
create function public.use_reward_voucher(
  business_id uuid, voucher_id uuid, request_id uuid, purchase_total jsonb default null, reference text default null
)
returns jsonb language sql volatile security invoker set search_path = '' as $$
  select private.use_reward_voucher($1, $2, $3, $4, $5);
$$;
revoke all on function private.use_reward_voucher(uuid, uuid, uuid, jsonb, text), public.use_reward_voucher(uuid, uuid, uuid, jsonb, text)
  from public, anon, authenticated, service_role;
grant execute on function private.use_reward_voucher(uuid, uuid, uuid, jsonb, text), public.use_reward_voucher(uuid, uuid, uuid, jsonb, text)
  to authenticated;

-- Admin reward catalog management RPCs.
create function private.list_admin_rewards(p_business uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare offers jsonb;
begin
  perform private.reward_user();
  perform private.loyalty_operator(p_business, true, false);
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', o.id, 'title', o.title, 'description', o.description, 'reward_type', o.reward_type,
    'points_cost', o.points_cost::text, 'discount_amount', o.discount_amount::text,
    'display_order', o.display_order, 'is_active', o.is_active
  ) order by o.display_order asc, o.points_cost asc, o.id asc), '[]'::jsonb) into offers
  from public.reward_offers o where o.business_id = p_business;
  return jsonb_build_object('business_id', p_business, 'offers', offers);
end;
$$;
create function public.list_admin_rewards(business_id uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.list_admin_rewards($1);
$$;

create function private.save_reward_offer(p_business uuid, p_offer jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  offer_id uuid := nullif(btrim(coalesce(p_offer->>'id', '')), '')::uuid;
  t text := btrim(coalesce(p_offer->>'title', ''));
  d text := btrim(coalesce(p_offer->>'description', ''));
  rtype text := coalesce(p_offer->>'reward_type', 'free_item');
  cost bigint := (p_offer->>'points_cost')::bigint;
  disc numeric := case when rtype = 'discount' then private.parse_paid_amount(p_offer->'discount_amount') else null end;
  ord integer := coalesce((p_offer->>'display_order')::integer, 0);
  active_flag boolean := coalesce((p_offer->>'is_active')::boolean, true);
  saved public.reward_offers;
begin
  perform private.reward_user();
  perform private.loyalty_operator(p_business, true, true);
  perform 1 from public.businesses b join public.business_entitlements e on e.business_id = b.id
    where b.id = p_business and b.is_active and e.loyalty_enabled for share of b, e;
  if not found then raise exception using errcode = 'PT403', message = 'loyalty_unavailable'; end if;
  if char_length(t) not between 1 and 120 or char_length(d) > 300 or cost is null or cost not between 1 and 1000000
    or rtype not in ('free_item', 'points_and_cash', 'upgrade', 'bogo', 'experience', 'discount')
    or ord not between 0 and 10000 then
    raise exception using errcode = 'PT400', message = 'invalid_reward_offer';
  end if;
  if offer_id is not null then
    update public.reward_offers
    set title = t, description = d, reward_type = rtype, points_cost = cost,
        discount_amount = disc, display_order = ord, is_active = active_flag
    where id = offer_id and business_id = p_business
    returning * into saved;
    if not found then raise exception using errcode = 'PT404', message = 'reward_not_found'; end if;
  else
    insert into public.reward_offers (business_id, title, description, reward_type, points_cost, discount_amount, display_order, is_active)
    values (p_business, t, d, rtype, cost, disc, ord, active_flag)
    returning * into saved;
  end if;
  return jsonb_build_object(
    'id', saved.id, 'title', saved.title, 'description', saved.description, 'reward_type', saved.reward_type,
    'points_cost', saved.points_cost::text, 'discount_amount', saved.discount_amount::text,
    'display_order', saved.display_order, 'is_active', saved.is_active
  );
end;
$$;
create function public.save_reward_offer(business_id uuid, offer jsonb)
returns jsonb language sql volatile security invoker set search_path = '' as $$
  select private.save_reward_offer($1, $2);
$$;

revoke all on function private.list_admin_rewards(uuid), public.list_admin_rewards(uuid),
  private.save_reward_offer(uuid, jsonb), public.save_reward_offer(uuid, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function private.list_admin_rewards(uuid), public.list_admin_rewards(uuid),
  private.save_reward_offer(uuid, jsonb), public.save_reward_offer(uuid, jsonb)
  to authenticated;

-- 5. Inverted flow: 90-second single-use purchase claim QR generated by bar/cashier.
create table if not exists public.purchase_claim_tokens (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on update restrict on delete restrict,
  actor_id uuid not null references public.profiles(id) on update restrict on delete restrict,
  actor_role text not null check (actor_role in ('admin', 'staff')),
  paid_amount numeric not null check (paid_amount > 0 and paid_amount <= 999999999999.99 and paid_amount <> 'NaN'::numeric and scale(paid_amount) <= 2),
  currency_per_point numeric not null check (currency_per_point > 0 and currency_per_point <= 999999999999.99 and currency_per_point <> 'NaN'::numeric and scale(currency_per_point) <= 2),
  points_preview bigint not null check (points_preview >= 0),
  reference text check (reference is null or (char_length(reference) between 1 and 120 and btrim(reference) = reference)),
  request_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  claimed_by uuid references public.profiles(id) on update restrict on delete restrict,
  claimed_at timestamptz,
  transaction_id uuid,
  cancelled_at timestamptz,
  unique (business_id, request_id),
  foreign key (business_id, transaction_id) references public.point_transactions(business_id, id) on update restrict on delete restrict
);
create index if not exists purchase_claim_tokens_actor_idx on public.purchase_claim_tokens (business_id, actor_id, created_at desc);
alter table public.purchase_claim_tokens enable row level security;
revoke all on public.purchase_claim_tokens from public, anon, authenticated, service_role;

create function private.purchase_token_receipt(t public.purchase_claim_tokens)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'id', t.id,
    'business_id', t.business_id,
    'paid_amount', t.paid_amount::text,
    'currency_per_point', t.currency_per_point::text,
    'points_preview', t.points_preview::text,
    'reference', t.reference,
    'request_id', t.request_id,
    'created_at', t.created_at,
    'expires_at', t.expires_at,
    'status', case
      when t.claimed_by is not null then 'claimed'
      when t.cancelled_at is not null then 'cancelled'
      when t.expires_at <= pg_catalog.clock_timestamp() then 'expired'
      else 'pending'
    end,
    'claimed_at', t.claimed_at,
    'claimed_customer_name', (select p.display_name from public.profiles p where p.id = t.claimed_by),
    'claimed_customer_code', (select p.customer_code from public.profiles p where p.id = t.claimed_by)
  )
$$;
revoke all on function private.purchase_token_receipt(public.purchase_claim_tokens) from public, anon, authenticated, service_role;

create function private.create_purchase_claim_qr(p_business uuid, p_paid_amount jsonb, p_request_id uuid, p_reference text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  actor uuid := private.reward_user();
  op_role text;
  amount numeric := private.parse_paid_amount(p_paid_amount);
  ref text := nullif(btrim(coalesce(p_reference, '')), '');
  rule record;
  existing public.purchase_claim_tokens;
  created public.purchase_claim_tokens;
begin
  op_role := private.loyalty_operator(p_business, false, true);
  if p_request_id is null or (ref is not null and char_length(ref) > 120) then
    raise exception using errcode = 'PT400', message = 'invalid_request_or_reference';
  end if;
  select * into existing from public.purchase_claim_tokens where business_id = p_business and request_id = p_request_id;
  if found then
    if existing.actor_id <> actor or existing.paid_amount <> amount or existing.reference is distinct from ref then
      raise exception using errcode = 'PT409', message = 'idempotency_conflict';
    end if;
    return private.purchase_token_receipt(existing);
  end if;
  select s.currency_per_point, s.points_enabled into rule
  from public.businesses b
  join public.business_entitlements e on e.business_id = b.id
  join public.loyalty_settings s on s.business_id = b.id
  where b.id = p_business and b.is_active and e.loyalty_enabled and s.points_enabled for share of b, e, s;
  if not found then raise exception using errcode = 'PT403', message = 'points_disabled_or_unconfigured'; end if;

  insert into public.purchase_claim_tokens (
    business_id, actor_id, actor_role, paid_amount, currency_per_point, points_preview, reference, request_id, expires_at
  ) values (
    p_business, actor, op_role, amount, rule.currency_per_point,
    pg_catalog.floor(amount / rule.currency_per_point)::bigint, ref, p_request_id,
    pg_catalog.clock_timestamp() + interval '90 seconds'
  ) returning * into created;
  return private.purchase_token_receipt(created);
end;
$$;

create function private.get_purchase_claim_status(p_business uuid, p_token_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  actor uuid := private.reward_user();
  op_role text;
  tok public.purchase_claim_tokens;
begin
  op_role := private.loyalty_operator(p_business, false, false);
  select * into tok from public.purchase_claim_tokens where id = p_token_id and business_id = p_business;
  if not found or (op_role <> 'admin' and tok.actor_id <> actor) then
    raise exception using errcode = 'PT404', message = 'purchase_qr_not_found';
  end if;
  return private.purchase_token_receipt(tok);
end;
$$;

create function private.cancel_purchase_claim_qr(p_business uuid, p_token_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  actor uuid := private.reward_user();
  op_role text;
  tok public.purchase_claim_tokens;
begin
  op_role := private.loyalty_operator(p_business, false, true);
  select * into tok from public.purchase_claim_tokens where id = p_token_id and business_id = p_business for update;
  if not found or (op_role <> 'admin' and tok.actor_id <> actor) then
    raise exception using errcode = 'PT404', message = 'purchase_qr_not_found';
  end if;
  if tok.claimed_by is null and tok.cancelled_at is null then
    update public.purchase_claim_tokens set cancelled_at = pg_catalog.clock_timestamp() where id = tok.id returning * into tok;
  end if;
  return private.purchase_token_receipt(tok);
end;
$$;

create function private.claim_purchase_qr(p_business uuid, p_token_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  caller uuid := private.reward_user();
  tok public.purchase_claim_tokens;
  cust_code text;
  tx public.point_transactions;
begin
  perform 1 from public.businesses b join public.business_entitlements e on e.business_id = b.id
    join public.loyalty_settings s on s.business_id = b.id
    where b.id = p_business and b.is_active and e.loyalty_enabled and s.points_enabled for share of b, e, s;
  if not found then raise exception using errcode = 'PT403', message = 'points_disabled_or_unconfigured'; end if;

  select * into tok from public.purchase_claim_tokens where id = p_token_id and business_id = p_business for update;
  if not found then raise exception using errcode = 'PT404', message = 'purchase_qr_not_found'; end if;
  if tok.actor_id = caller then raise exception using errcode = 'PT403', message = 'self_credit_denied'; end if;

  if tok.claimed_by = caller and tok.transaction_id is not null then
    select * into tx from public.point_transactions where id = tok.transaction_id and business_id = p_business;
    return private.loyalty_receipt(tx);
  end if;
  if tok.claimed_by is not null then raise exception using errcode = 'PT409', message = 'purchase_qr_already_claimed'; end if;
  if tok.cancelled_at is not null then raise exception using errcode = 'PT409', message = 'purchase_qr_cancelled'; end if;
  if tok.expires_at <= pg_catalog.clock_timestamp() then raise exception using errcode = 'PT409', message = 'purchase_qr_expired'; end if;

  select p.customer_code into cust_code from public.profiles p where p.id = caller for update;
  if not found then raise exception using errcode = 'PT404', message = 'customer_unavailable'; end if;

  insert into public.point_transactions (
    business_id, customer_id, customer_code, actor_id, actor_role, entry_type,
    paid_amount, currency_per_point, points_delta, request_id, reference
  ) values (
    p_business, caller, cust_code, tok.actor_id, tok.actor_role, 'credit',
    tok.paid_amount, tok.currency_per_point,
    pg_catalog.floor(tok.paid_amount / tok.currency_per_point)::bigint,
    tok.id, tok.reference
  ) returning * into tx;

  update public.purchase_claim_tokens
  set claimed_by = caller, claimed_at = pg_catalog.clock_timestamp(), transaction_id = tx.id
  where id = tok.id;

  return private.loyalty_receipt(tx);
end;
$$;

create function public.create_purchase_claim_qr(business_id uuid, paid_amount jsonb, request_id uuid, reference text default null)
returns jsonb language sql volatile security invoker set search_path = '' as $$
  select private.create_purchase_claim_qr($1, $2, $3, $4);
$$;
create function public.get_purchase_claim_status(business_id uuid, token_id uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.get_purchase_claim_status($1, $2);
$$;
create function public.cancel_purchase_claim_qr(business_id uuid, token_id uuid)
returns jsonb language sql volatile security invoker set search_path = '' as $$
  select private.cancel_purchase_claim_qr($1, $2);
$$;
create function public.claim_purchase_qr(business_id uuid, token_id uuid)
returns jsonb language sql volatile security invoker set search_path = '' as $$
  select private.claim_purchase_qr($1, $2);
$$;

revoke all on function
  private.create_purchase_claim_qr(uuid, jsonb, uuid, text),
  private.get_purchase_claim_status(uuid, uuid),
  private.cancel_purchase_claim_qr(uuid, uuid),
  private.claim_purchase_qr(uuid, uuid),
  public.create_purchase_claim_qr(uuid, jsonb, uuid, text),
  public.get_purchase_claim_status(uuid, uuid),
  public.cancel_purchase_claim_qr(uuid, uuid),
  public.claim_purchase_qr(uuid, uuid)
  from public, anon, authenticated, service_role;

grant execute on function
  private.create_purchase_claim_qr(uuid, jsonb, uuid, text),
  private.get_purchase_claim_status(uuid, uuid),
  private.cancel_purchase_claim_qr(uuid, uuid),
  private.claim_purchase_qr(uuid, uuid),
  public.create_purchase_claim_qr(uuid, jsonb, uuid, text),
  public.get_purchase_claim_status(uuid, uuid),
  public.cancel_purchase_claim_qr(uuid, uuid),
  public.claim_purchase_qr(uuid, uuid)
  to authenticated;

notify pgrst, 'reload schema';
commit;
