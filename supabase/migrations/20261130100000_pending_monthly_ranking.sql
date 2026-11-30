-- Preserve existing permissions and payout ledger; recover monthly periods oldest first.
begin;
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
  pending_months jsonb := '[]'::jsonb;
  previous_offset integer := -1;
  oldest_month text;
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
    s.business_id := p_business; s.enabled := true; s.monthly_enabled := true; s.weekly_enabled := false;
    s.monthly_top1_points := 250; s.monthly_top2_points := 150; s.monthly_top3_points := 75;
    s.weekly_top1_points := 150; s.weekly_top2_points := 75; s.weekly_top3_points := 40;
    s.monthly_prize_note := ''; s.weekly_prize_note := '';
  end if;
  period_enabled := case when p_period = 'weekly' then s.weekly_enabled else s.monthly_enabled end;
  if period_enabled and (s.enabled or admin_access) then
    current_snap := private.ranking_snapshot(p_business, b.timezone, p_period, 0, caller);
    if admin_access then
      if p_period = 'monthly' then
        select coalesce(jsonb_agg(m.period_key order by m.period_key), '[]'::jsonb)
          into pending_months
        from (
          select distinct to_char(u.created_at at time zone b.timezone, 'YYYY-MM') as period_key
          from public.reward_redemption_uses u
          join public.reward_redemptions r on r.business_id = u.business_id and r.id = u.redemption_id
          where u.business_id = p_business and r.points_cost > 0
            and u.created_at < (date_trunc('month', now() at time zone b.timezone) at time zone b.timezone)
        ) m
        where not private.ranking_period_closed(p_business, 'monthly', m.period_key);
        oldest_month := pending_months->>0;
        if oldest_month is not null then
          previous_offset := (extract(year from to_date(oldest_month || '-01', 'YYYY-MM-DD'))::integer - extract(year from now() at time zone b.timezone)::integer) * 12
            + extract(month from to_date(oldest_month || '-01', 'YYYY-MM-DD'))::integer - extract(month from now() at time zone b.timezone)::integer;
        end if;
      end if;
      prev_snap := private.ranking_snapshot(p_business, b.timezone, p_period, previous_offset, caller);
      if previous_offset < -1 then
        prev_snap := jsonb_set(prev_snap, '{period_label}', to_jsonb('Mes pendiente (' || oldest_month || ')'));
      end if;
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
    'current', current_snap, 'previous', prev_snap, 'previous_awards', prev_awards, 'previous_closed', prev_closed, 'pending_months', pending_months
  );
end;
$$;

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
  offset_month integer := -1;
  reviewed jsonb;
  closed_snapshot jsonb;
  closed_awards jsonb;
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
    -- Only an already closed month or the oldest reviewed pending month can be closed.
    if p_expected_key !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' or p_expected_key < '0001-01' then
      raise exception using errcode = 'PT409', message = 'ranking_period_changed';
    end if;
    start_local := to_date(p_expected_key || '-01', 'YYYY-MM-DD')::timestamp;
    end_local := start_local + interval '1 month';
    if end_local > date_trunc('month', now() at time zone b.timezone) then
      raise exception using errcode = 'PT409', message = 'ranking_period_changed';
    end if;
    p_key := p_expected_key;
    offset_month := (extract(year from start_local)::integer - extract(year from now() at time zone b.timezone)::integer) * 12
      + extract(month from start_local)::integer - extract(month from now() at time zone b.timezone)::integer;
  end if;
  if p_expected_key <> p_key then
    raise exception using errcode = 'PT409', message = 'ranking_period_changed';
  end if;
  reviewed := private.get_business_ranking(p_business, p_period);
  if not private.ranking_period_closed(p_business, p_period, p_key) then
    if reviewed->'previous'->>'period_key' is distinct from p_key then
      raise exception using errcode = 'PT409', message = 'ranking_period_changed';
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
  end if;
  closed_snapshot := private.ranking_snapshot(p_business, b.timezone, p_period, offset_month, caller);
  if offset_month < -1 then
    closed_snapshot := jsonb_set(closed_snapshot, '{period_label}', to_jsonb('Mes cerrado (' || p_key || ')'));
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('rank', a.rank_position, 'points_awarded', a.points_awarded::text, 'created_at', a.created_at) order by a.rank_position), '[]'::jsonb)
    into closed_awards from public.ranking_period_awards a
    where a.business_id = p_business and a.period_kind = p_period and a.period_key = p_key;
  return private.get_business_ranking(p_business, p_period) || jsonb_build_object(
    'previous', closed_snapshot, 'previous_closed', true, 'previous_awards', closed_awards, 'newly_awarded', awarded_count);
end;
$$;



notify pgrst, 'reload schema';
commit;
