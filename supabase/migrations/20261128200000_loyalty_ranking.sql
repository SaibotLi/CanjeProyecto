-- Weekly and monthly points ranking (privacy-first nicknames/initials, configurable Top 1-3 awards, and closed-period payout).
begin;

-- 1. Profile privacy fields for public/member leaderboards.
alter table public.profiles
  add column if not exists ranking_nick text,
  add column if not exists ranking_hidden boolean not null default false;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.profiles'::regclass and conname = 'profiles_ranking_nick_check'
  ) then
    alter table public.profiles add constraint profiles_ranking_nick_check
      check (ranking_nick is null or (char_length(btrim(ranking_nick)) between 1 and 20 and btrim(ranking_nick) = ranking_nick));
  end if;
end $$;

grant update (ranking_nick, ranking_hidden) on public.profiles to authenticated;

-- 2. Per-business ranking configuration (can be disabled; configurable Top 1-3 prizes).
create table if not exists public.loyalty_ranking_settings (
  business_id uuid primary key references public.businesses(id) on update restrict on delete restrict,
  enabled boolean not null default true,
  monthly_enabled boolean not null default true,
  weekly_enabled boolean not null default true,
  monthly_top1_points integer not null default 1000 check (monthly_top1_points between 0 and 50000),
  monthly_top2_points integer not null default 500 check (monthly_top2_points between 0 and 50000),
  monthly_top3_points integer not null default 250 check (monthly_top3_points between 0 and 50000),
  weekly_top1_points integer not null default 250 check (weekly_top1_points between 0 and 20000),
  weekly_top2_points integer not null default 120 check (weekly_top2_points between 0 and 20000),
  weekly_top3_points integer not null default 60 check (weekly_top3_points between 0 and 20000),
  monthly_prize_note text not null default '' check (char_length(monthly_prize_note) <= 160),
  weekly_prize_note text not null default '' check (char_length(weekly_prize_note) <= 160),
  updated_at timestamptz not null default now()
);

alter table public.loyalty_ranking_settings enable row level security;
revoke all on public.loyalty_ranking_settings from public, anon, authenticated, service_role;

drop trigger if exists loyalty_ranking_settings_set_updated_at on public.loyalty_ranking_settings;
create trigger loyalty_ranking_settings_set_updated_at
  before update on public.loyalty_ranking_settings
  for each row execute function private.set_updated_at();

insert into public.loyalty_ranking_settings (
  business_id, enabled, monthly_enabled, weekly_enabled,
  monthly_top1_points, monthly_top2_points, monthly_top3_points,
  weekly_top1_points, weekly_top2_points, weekly_top3_points,
  monthly_prize_note, weekly_prize_note
)
select
  b.id, true, true, true,
  1000, 500, 250,
  250, 120, 60,
  'Top 1: 1.000 PTS · Top 2: 500 PTS · Top 3: 250 PTS',
  'Top 1: 250 PTS · Top 2: 120 PTS · Top 3: 60 PTS'
from public.businesses b
where b.slug = 'valhalla-space'
on conflict (business_id) do nothing;

-- 3. Immutable audit ledger for closed-period Top 1-3 payouts.
create table if not exists public.ranking_period_awards (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on update restrict on delete restrict,
  customer_id uuid not null references public.profiles(id) on update restrict on delete restrict,
  period_kind text not null check (period_kind in ('weekly', 'monthly')),
  period_key text not null check (period_key ~ '^[0-9]{4}-(W[0-9]{2}|[0-9]{2})$'),
  rank_position integer not null check (rank_position between 1 and 3),
  points_awarded bigint not null check (points_awarded > 0 and points_awarded <= 50000),
  awarded_by uuid not null references public.profiles(id) on update restrict on delete restrict,
  created_at timestamptz not null default clock_timestamp(),
  unique (business_id, period_kind, period_key, rank_position),
  unique (business_id, period_kind, period_key, customer_id)
);

alter table public.ranking_period_awards enable row level security;
revoke all on public.ranking_period_awards from public, anon, authenticated, service_role;

drop trigger if exists ranking_period_awards_immutable on public.ranking_period_awards;
create trigger ranking_period_awards_immutable
  before update or delete on public.ranking_period_awards
  for each row execute function private.prevent_economic_mutation();

drop trigger if exists ranking_period_awards_no_truncate on public.ranking_period_awards;
create trigger ranking_period_awards_no_truncate
  before truncate on public.ranking_period_awards
  for each statement execute function private.prevent_economic_mutation();

-- Include ranking prize payouts inside the unified redeemable balance.
create or replace function private.reward_balance(p_business uuid, p_customer uuid)
returns numeric language sql stable security invoker set search_path = '' as $$
  select coalesce((select sum(points_delta) from public.point_transactions where business_id = p_business and customer_id = p_customer), 0)
       + coalesce((select sum(points_awarded) from public.achievement_point_claims where business_id = p_business and customer_id = p_customer), 0)
       + coalesce((select sum(points_awarded) from public.ranking_period_awards where business_id = p_business and customer_id = p_customer), 0)
       - coalesce((select sum(points_cost) from public.reward_redemptions where business_id = p_business and customer_id = p_customer), 0)
$$;

-- 4. Privacy helper: never exposes full surname, email, or UUID.
create or replace function private.ranking_display_label(
  p_display_name text,
  p_ranking_nick text,
  p_ranking_hidden boolean,
  p_customer_code text
)
returns text language plpgsql immutable set search_path = '' as $$
declare
  nick text := nullif(btrim(coalesce(p_ranking_nick, '')), '');
  full_name text := nullif(btrim(coalesce(p_display_name, '')), '');
  parts text[];
  code_tag text := upper(left(coalesce(p_customer_code, '0000'), 4));
begin
  if coalesce(p_ranking_hidden, false) then
    if full_name is not null then
      parts := regexp_split_to_array(full_name, '\s+');
      if array_length(parts, 1) >= 2 then
        return upper(left(parts[1], 1)) || '. ' || upper(left(parts[array_length(parts, 1)], 1)) || '.';
      end if;
      return upper(left(parts[1], 1)) || '. · #' || left(code_tag, 2);
    end if;
    if nick is not null then
      return upper(left(nick, 1)) || '. · #' || left(code_tag, 2);
    end if;
    return 'Socio #' || left(code_tag, 2);
  end if;

  if nick is not null then
    return nick;
  end if;

  if full_name is not null then
    parts := regexp_split_to_array(full_name, '\s+');
    if array_length(parts, 1) >= 2 then
      return parts[1] || ' ' || upper(left(parts[array_length(parts, 1)], 1)) || '.';
    end if;
    return parts[1];
  end if;

  return 'Socio #' || code_tag;
end;
$$;
revoke all on function private.ranking_display_label(text, text, boolean, text)
  from public, anon, authenticated, service_role;

-- 5. Compute ranking rows for a local period offset (0 = current, -1 = previous closed).
create or replace function private.ranking_snapshot(
  p_business uuid,
  p_tz text,
  p_kind text,
  p_offset integer,
  p_caller uuid
)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  local_now timestamp := now() at time zone p_tz;
  start_local timestamp;
  end_local timestamp;
  p_key text;
  p_label text;
  entries jsonb;
  self_entry jsonb;
begin
  if p_kind = 'weekly' then
    start_local := date_trunc('week', local_now) + (p_offset * interval '7 days');
    end_local := start_local + interval '7 days';
    p_key := to_char(start_local, 'IYYY-"W"IW');
    p_label := case when p_offset = 0 then 'Semana actual (Lun–Dom)' else 'Semana anterior (' || p_key || ')' end;
  else
    start_local := date_trunc('month', local_now) + (p_offset * interval '1 month');
    end_local := start_local + interval '1 month';
    p_key := to_char(start_local, 'YYYY-MM');
    p_label := case when p_offset = 0 then 'Mes actual (' || p_key || ')' else 'Mes anterior (' || p_key || ')' end;
  end if;

  with valid_credits as (
    select
      t.customer_id,
      sum(t.points_delta)::bigint as points_earned,
      count(distinct (t.created_at at time zone p_tz)::date)::bigint as visits,
      min(t.created_at) as first_at
    from public.point_transactions t
    where t.business_id = p_business
      and t.entry_type = 'credit'
      and (t.created_at at time zone p_tz) >= start_local
      and (t.created_at at time zone p_tz) < end_local
      and not exists (
        select 1 from public.point_transactions r
        where r.business_id = p_business and r.reverses_id = t.id
      )
    group by t.customer_id
    having sum(t.points_delta) > 0
  ),
  ranked as (
    select
      row_number() over (order by vc.points_earned desc, vc.first_at asc, vc.customer_id asc)::integer as rank_pos,
      vc.customer_id,
      vc.points_earned,
      vc.visits,
      (vc.customer_id = p_caller) as is_self,
      private.ranking_display_label(p.display_name, p.ranking_nick, p.ranking_hidden, p.customer_code) as label
    from valid_credits vc
    join public.profiles p on p.id = vc.customer_id
  )
  select
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'rank', r.rank_pos,
        'label', r.label,
        'points', r.points_earned::text,
        'visits', r.visits,
        'is_self', r.is_self
      ) order by r.rank_pos asc)
      from ranked r where r.rank_pos <= 10
    ), '[]'::jsonb),
    (
      select jsonb_build_object(
        'rank', r.rank_pos,
        'label', r.label,
        'points', r.points_earned::text,
        'visits', r.visits,
        'is_self', true
      )
      from ranked r where r.is_self limit 1
    )
  into entries, self_entry;

  return jsonb_build_object(
    'period_kind', p_kind,
    'period_key', p_key,
    'period_label', p_label,
    'entries', entries,
    'self_entry', self_entry
  );
end;
$$;
revoke all on function private.ranking_snapshot(uuid, text, text, integer, uuid)
  from public, anon, authenticated, service_role;

-- 6. Public-authenticated RPC to read ranking + settings + admin previous-period payout state.
create or replace function private.get_business_ranking(p_business uuid, p_period text default 'monthly')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  caller uuid := private.reward_user();
  b public.businesses;
  loyalty_active boolean;
  is_admin boolean;
  s public.loyalty_ranking_settings;
  period_kind text := case when p_period = 'weekly' then 'weekly' else 'monthly' end;
  current_snap jsonb;
  prev_snap jsonb := null;
  prev_awards jsonb := '[]'::jsonb;
  prev_key text;
begin
  select * into b from public.businesses where id = p_business;
  if not found or not b.is_active then
    raise exception using errcode = 'PT403', message = 'business_unavailable';
  end if;
  select exists(
    select 1 from public.business_entitlements e
    join public.loyalty_settings ls on ls.business_id = e.business_id
    where e.business_id = p_business and e.loyalty_enabled and ls.points_enabled
  ) into loyalty_active;
  if not loyalty_active then
    raise exception using errcode = 'PT403', message = 'loyalty_unavailable';
  end if;

  is_admin := private.is_business_admin(p_business);
  select * into s from public.loyalty_ranking_settings where business_id = p_business;
  if not found then
    s.business_id := p_business;
    s.enabled := true;
    s.monthly_enabled := true;
    s.weekly_enabled := true;
    s.monthly_top1_points := 1000;
    s.monthly_top2_points := 500;
    s.monthly_top3_points := 250;
    s.weekly_top1_points := 250;
    s.weekly_top2_points := 120;
    s.weekly_top3_points := 60;
    s.monthly_prize_note := '';
    s.weekly_prize_note := '';
  end if;

  if not s.enabled and not is_admin then
    return jsonb_build_object(
      'business_id', p_business,
      'enabled', false,
      'is_admin', false,
      'settings', jsonb_build_object(
        'enabled', false, 'monthly_enabled', s.monthly_enabled, 'weekly_enabled', s.weekly_enabled,
        'monthly_top1_points', s.monthly_top1_points, 'monthly_top2_points', s.monthly_top2_points, 'monthly_top3_points', s.monthly_top3_points,
        'weekly_top1_points', s.weekly_top1_points, 'weekly_top2_points', s.weekly_top2_points, 'weekly_top3_points', s.weekly_top3_points,
        'monthly_prize_note', s.monthly_prize_note, 'weekly_prize_note', s.weekly_prize_note
      )
    );
  end if;

  current_snap := private.ranking_snapshot(p_business, b.timezone, period_kind, 0, caller);
  if is_admin then
    prev_snap := private.ranking_snapshot(p_business, b.timezone, period_kind, -1, caller);
    prev_key := prev_snap->>'period_key';
    select coalesce(jsonb_agg(jsonb_build_object(
      'rank', a.rank_position,
      'points_awarded', a.points_awarded::text,
      'created_at', a.created_at
    ) order by a.rank_position), '[]'::jsonb)
    into prev_awards
    from public.ranking_period_awards a
    where a.business_id = p_business and a.period_kind = period_kind and a.period_key = prev_key;
  end if;

  return jsonb_build_object(
    'business_id', p_business,
    'enabled', s.enabled,
    'is_admin', is_admin,
    'settings', jsonb_build_object(
      'enabled', s.enabled,
      'monthly_enabled', s.monthly_enabled,
      'weekly_enabled', s.weekly_enabled,
      'monthly_top1_points', s.monthly_top1_points,
      'monthly_top2_points', s.monthly_top2_points,
      'monthly_top3_points', s.monthly_top3_points,
      'weekly_top1_points', s.weekly_top1_points,
      'weekly_top2_points', s.weekly_top2_points,
      'weekly_top3_points', s.weekly_top3_points,
      'monthly_prize_note', s.monthly_prize_note,
      'weekly_prize_note', s.weekly_prize_note
    ),
    'current', current_snap,
    'previous', prev_snap,
    'previous_awards', prev_awards
  );
end;
$$;

create or replace function public.get_business_ranking(business_id uuid, period_kind text default 'monthly')
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.get_business_ranking($1, $2);
$$;

-- 7. Admin RPC to save ranking settings.
create or replace function private.save_ranking_settings(p_business uuid, p_settings jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  en boolean := coalesce((p_settings->>'enabled')::boolean, true);
  me boolean := coalesce((p_settings->>'monthly_enabled')::boolean, true);
  we boolean := coalesce((p_settings->>'weekly_enabled')::boolean, true);
  mt1 integer := coalesce((p_settings->>'monthly_top1_points')::integer, 1000);
  mt2 integer := coalesce((p_settings->>'monthly_top2_points')::integer, 500);
  mt3 integer := coalesce((p_settings->>'monthly_top3_points')::integer, 250);
  wt1 integer := coalesce((p_settings->>'weekly_top1_points')::integer, 250);
  wt2 integer := coalesce((p_settings->>'weekly_top2_points')::integer, 120);
  wt3 integer := coalesce((p_settings->>'weekly_top3_points')::integer, 60);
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

create or replace function public.save_ranking_settings(business_id uuid, settings jsonb)
returns jsonb language sql volatile security invoker set search_path = '' as $$
  select private.save_ranking_settings($1, $2);
$$;

-- 8. Admin RPC to award closed-period Top 1-3 prizes idempotently.
create or replace function private.award_ranking_winners(p_business uuid, p_period text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  caller uuid := private.reward_user();
  b public.businesses;
  s public.loyalty_ranking_settings;
  period_kind text := case when p_period = 'weekly' then 'weekly' else 'monthly' end;
  local_now timestamp;
  start_local timestamp;
  end_local timestamp;
  p_key text;
  winner record;
  prize bigint;
  awarded_count integer := 0;
begin
  perform private.loyalty_operator(p_business, true, true);
  select * into b from public.businesses where id = p_business and is_active for share;
  if not found then raise exception using errcode = 'PT403', message = 'business_unavailable'; end if;
  perform 1 from public.business_entitlements e join public.loyalty_settings ls on ls.business_id = e.business_id
    where e.business_id = p_business and e.loyalty_enabled and ls.points_enabled for share of e, ls;
  if not found then raise exception using errcode = 'PT403', message = 'loyalty_unavailable'; end if;

  select * into s from public.loyalty_ranking_settings where business_id = p_business for share;
  if not found or not s.enabled then
    raise exception using errcode = 'PT403', message = 'ranking_disabled';
  end if;

  local_now := now() at time zone b.timezone;
  if period_kind = 'weekly' then
    start_local := date_trunc('week', local_now) - interval '7 days';
    end_local := start_local + interval '7 days';
    p_key := to_char(start_local, 'IYYY-"W"IW');
  else
    start_local := date_trunc('month', local_now) - interval '1 month';
    end_local := start_local + interval '1 month';
    p_key := to_char(start_local, 'YYYY-MM');
  end if;

  for winner in
    with valid_credits as (
      select
        t.customer_id,
        sum(t.points_delta)::bigint as points_earned,
        min(t.created_at) as first_at
      from public.point_transactions t
      where t.business_id = p_business
        and t.entry_type = 'credit'
        and (t.created_at at time zone b.timezone) >= start_local
        and (t.created_at at time zone b.timezone) < end_local
        and not exists (
          select 1 from public.point_transactions r
          where r.business_id = p_business and r.reverses_id = t.id
        )
      group by t.customer_id
      having sum(t.points_delta) > 0
    )
    select
      row_number() over (order by points_earned desc, first_at asc, customer_id asc)::integer as rank_pos,
      customer_id
    from valid_credits
    order by rank_pos asc
    limit 3
  loop
    prize := case
      when period_kind = 'weekly' and winner.rank_pos = 1 then s.weekly_top1_points
      when period_kind = 'weekly' and winner.rank_pos = 2 then s.weekly_top2_points
      when period_kind = 'weekly' and winner.rank_pos = 3 then s.weekly_top3_points
      when period_kind = 'monthly' and winner.rank_pos = 1 then s.monthly_top1_points
      when period_kind = 'monthly' and winner.rank_pos = 2 then s.monthly_top2_points
      when period_kind = 'monthly' and winner.rank_pos = 3 then s.monthly_top3_points
      else 0
    end;
    if prize > 0 and winner.customer_id <> caller then
      insert into public.ranking_period_awards (
        business_id, customer_id, period_kind, period_key, rank_position, points_awarded, awarded_by
      ) values (
        p_business, winner.customer_id, period_kind, p_key, winner.rank_pos, prize, caller
      ) on conflict do nothing;
      if found then awarded_count := awarded_count + 1; end if;
    end if;
  end loop;

  return private.get_business_ranking(p_business, period_kind) || jsonb_build_object('newly_awarded', awarded_count);
end;
$$;

create or replace function public.award_ranking_winners(business_id uuid, period_kind text)
returns jsonb language sql volatile security invoker set search_path = '' as $$
  select private.award_ranking_winners($1, $2);
$$;

revoke all on function
  private.get_business_ranking(uuid, text),
  public.get_business_ranking(uuid, text),
  private.save_ranking_settings(uuid, jsonb),
  public.save_ranking_settings(uuid, jsonb),
  private.award_ranking_winners(uuid, text),
  public.award_ranking_winners(uuid, text)
  from public, anon, authenticated, service_role;

grant execute on function
  private.get_business_ranking(uuid, text),
  public.get_business_ranking(uuid, text),
  private.save_ranking_settings(uuid, jsonb),
  public.save_ranking_settings(uuid, jsonb),
  private.award_ranking_winners(uuid, text),
  public.award_ranking_winners(uuid, text)
  to authenticated;

notify pgrst, 'reload schema';
commit;
