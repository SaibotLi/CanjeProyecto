-- Cards V1: repair ranking reads and make previous-period payouts final/idempotent.
-- Additive: existing ranking awards and balances are preserved.
begin;

create table if not exists public.ranking_period_closures (
  business_id uuid not null references public.businesses(id) on update restrict on delete restrict,
  period_kind text not null check (period_kind in ('weekly', 'monthly')),
  period_key text not null check (period_key ~ '^[0-9]{4}-(W[0-9]{2}|[0-9]{2})$'),
  closed_by uuid not null references public.profiles(id) on update restrict on delete restrict,
  closed_at timestamptz not null default clock_timestamp(),
  primary key (business_id, period_kind, period_key)
);
alter table public.ranking_period_closures enable row level security;
revoke all on public.ranking_period_closures from public, anon, authenticated, service_role;
drop trigger if exists ranking_period_closures_immutable on public.ranking_period_closures;
create trigger ranking_period_closures_immutable before update or delete on public.ranking_period_closures
  for each row execute function private.prevent_economic_mutation();
drop trigger if exists ranking_period_closures_no_truncate on public.ranking_period_closures;
create trigger ranking_period_closures_no_truncate before truncate on public.ranking_period_closures
  for each statement execute function private.prevent_economic_mutation();

-- A legacy payout already present means the period is closed. Do not backfill,
-- adjust, reassign or reissue earlier awards.
create or replace function private.ranking_period_closed(p_business uuid, p_kind text, p_key text)
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists (select 1 from public.ranking_period_closures c
    where c.business_id = p_business and c.period_kind = p_kind and c.period_key = p_key)
    or exists (select 1 from public.ranking_period_awards a
    where a.business_id = p_business and a.period_kind = p_kind and a.period_key = p_key)
$$;
revoke all on function private.ranking_period_closed(uuid, text, text) from public, anon, authenticated, service_role;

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
    s.monthly_top1_points := 1000; s.monthly_top2_points := 500; s.monthly_top3_points := 250;
    s.weekly_top1_points := 250; s.weekly_top2_points := 120; s.weekly_top3_points := 60;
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

-- Use the exact previous period reviewed by the admin. A tab held through a
-- calendar boundary cannot accidentally close the next period. The settings
-- row serializes closing/retries and edits to prize configuration.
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
  -- One statement, deterministic tie-break, same non-reversed credit basis as
  -- the leaderboard. Skip the caller without redistributing positions.
  with valid_credits as (
    select t.customer_id, sum(t.points_delta) as points_earned, min(t.created_at) as first_at
    from public.point_transactions t
    where t.business_id = p_business and t.entry_type = 'credit'
      and t.created_at >= (start_local at time zone b.timezone)
      and t.created_at < (end_local at time zone b.timezone)
      and not exists (select 1 from public.point_transactions r where r.business_id = p_business and r.reverses_id = t.id)
    group by t.customer_id having sum(t.points_delta) > 0
  ), ranked as (
    select vc.customer_id, row_number() over (order by vc.points_earned desc, vc.first_at asc, vc.customer_id asc)::integer as rank_pos
    from valid_credits vc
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

create or replace function public.close_ranking_period(business_id uuid, period_kind text, expected_period_key text)
returns jsonb language sql volatile security invoker set search_path = '' as $$
  select private.close_ranking_period($1, $2, $3);
$$;

-- Older clients did not bind the selected period to their award request.
-- Preserve the RPC signature but fail closed until the frontend is updated.
create or replace function private.award_ranking_winners(p_business uuid, p_period text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.reward_user();
  perform private.loyalty_operator(p_business, true, true);
  raise exception using errcode = 'PT409', message = 'ranking_update_required';
end;
$$;

revoke all on function private.get_business_ranking(uuid, text), public.get_business_ranking(uuid, text),
  private.close_ranking_period(uuid, text, text), public.close_ranking_period(uuid, text, text),
  private.award_ranking_winners(uuid, text), public.award_ranking_winners(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function private.get_business_ranking(uuid, text), public.get_business_ranking(uuid, text),
  private.close_ranking_period(uuid, text, text), public.close_ranking_period(uuid, text, text),
  private.award_ranking_winners(uuid, text), public.award_ranking_winners(uuid, text) to authenticated;

notify pgrst, 'reload schema';
commit;
