begin;

-- Proyección SQL de conciliación operativa por operador en business_metrics.
-- Clasifica cada consumo confirmado y no revertido en un único canal (qr, request u otro)
-- evitando duplicaciones y sin alertas por umbrales de puntos.
create or replace function private.business_metrics(p_business uuid, p_days integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  caller uuid := private.reward_user();
  b public.businesses;
  loyalty boolean;
  local_now timestamp without time zone;
  today date;
  first_day date;
  start_at timestamptz;
  previous_start timestamptz;
  previous_end timestamptz;
  end_at timestamptz := statement_timestamp();
  ranking_points numeric := 0;
  catalog jsonb;
  metrics jsonb;
  audit_decisions jsonb := '[]'::jsonb;
  has_purchase_requests boolean := to_regclass('public.purchase_requests') is not null;
begin
  if p_days is null or p_days not in (7,30,90) then
    raise exception using errcode = 'PT400', message = 'invalid_metrics_period';
  end if;
  select * into b from public.businesses where id = p_business and is_active;
  if not found or not private.is_business_admin(p_business)
    or not exists (select 1 from public.business_memberships m where m.business_id = p_business and m.user_id = caller and m.role = 'admin') then
    raise exception using errcode = 'PT403', message = 'business_admin_required';
  end if;
  loyalty := exists (select 1 from public.business_entitlements e where e.business_id = p_business and e.loyalty_enabled);
  local_now := end_at at time zone b.timezone;
  today := local_now::date;
  first_day := today - (p_days - 1);
  start_at := first_day::timestamp at time zone b.timezone;
  previous_start := (first_day - p_days)::timestamp at time zone b.timezone;
  previous_end := (local_now - make_interval(days => p_days)) at time zone b.timezone;

  select jsonb_build_object(
    'categories', (select count(*) from public.menu_categories c where c.business_id = p_business and c.is_active),
    'active', count(*) filter (where i.is_active and c.is_active),
    'available', count(*) filter (where i.is_active and c.is_active and i.is_available),
    'sold_out', count(*) filter (where i.is_active and c.is_active and not i.is_available),
    'featured', count(*) filter (where i.is_active and c.is_active and i.is_available and i.is_featured),
    'hidden', count(*) filter (where not i.is_active or not c.is_active)
  ) into catalog
  from public.menu_items i join public.menu_categories c on c.business_id = i.business_id and c.id = i.category_id
  where i.business_id = p_business;
  if not loyalty then
    return jsonb_build_object('business_id', p_business, 'loyalty_enabled', false, 'period_days', p_days,
      'currency', b.currency_code, 'timezone', b.timezone, 'start_date', first_day, 'end_date', today,
      'catalog', catalog, 'loyalty', null);
  end if;

  if to_regclass('public.ranking_period_awards') is not null then
    select coalesce(sum(a.points_awarded),0) into ranking_points
      from public.ranking_period_awards a
      where a.business_id = p_business and a.created_at >= start_at and a.created_at < end_at;
  end if;

  if has_purchase_requests then
    select coalesce(jsonb_agg(to_jsonb(d) order by d.decided_at desc), '[]'::jsonb) into audit_decisions
    from (
      select
        r.id::text as id,
        coalesce(nullif(btrim(p.display_name), ''), 'Operador sin nombre') as decided_by_name,
        r.status,
        to_char(r.decided_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as decided_at
      from public.purchase_requests r
      left join public.profiles p on p.id = r.decided_by
      where r.business_id = p_business
        and r.status in ('approved', 'rejected')
        and r.decided_at >= start_at
        and r.decided_at < end_at
      order by r.decided_at desc
      limit 100
    ) d;
  end if;

  with purchases as materialized (
    select t.customer_id, t.actor_id, t.paid_amount, t.points_delta, t.id, t.request_id, t.created_at,
      t.created_at at time zone b.timezone as local_time
    from public.point_transactions t
    where t.business_id = p_business and t.entry_type = 'credit'
      and t.created_at >= previous_start and t.created_at < end_at
      and not exists (select 1 from public.point_transactions r where r.business_id = p_business and r.reverses_id = t.id)
  ),
  current_purchases as materialized (select * from purchases where created_at >= start_at),
  previous_purchases as (select * from purchases where created_at < previous_end),
  customers as (select customer_id, count(distinct local_time::date) as visits from current_purchases group by customer_id),
  previous_customers as (select customer_id, count(distinct local_time::date) as visits from previous_purchases group by customer_id),
  current_credit as (
    select coalesce(sum(paid_amount),0) as revenue, count(*) as credits, count(distinct customer_id) as clients,
      coalesce(round(avg(paid_amount),2),0) as ticket, coalesce(sum(points_delta),0) as purchase_points from current_purchases
  ),
  previous_credit as (
    select coalesce(sum(paid_amount),0) as revenue, count(*) as credits, count(distinct customer_id) as clients,
      coalesce(round(avg(paid_amount),2),0) as ticket from previous_purchases
  ),
  bonus as (
    select coalesce(sum(c.points_awarded),0) as points, count(*) as claims from public.achievement_point_claims c
    where c.business_id = p_business and c.created_at >= start_at and c.created_at < end_at
  ),
  requested as materialized (
    select r.id, r.reward_title, r.points_cost from public.reward_redemptions r
    where r.business_id = p_business and r.created_at >= start_at and r.created_at < end_at
  ),
  delivered as materialized (
    select u.redemption_id, u.actor_id, r.reward_title, r.points_cost
    from public.reward_redemption_uses u join public.reward_redemptions r on r.business_id = u.business_id and r.id = u.redemption_id
    where u.business_id = p_business and u.created_at >= start_at and u.created_at < end_at
  ),
  cohort as (
    select count(*) as requested, count(u.redemption_id) as delivered, count(*) - count(u.redemption_id) as pending,
      coalesce(sum(r.points_cost),0) as spent
    from requested r left join public.reward_redemption_uses u on u.business_id = p_business and u.redemption_id = r.id and u.created_at < end_at
  ),
  delivered_summary as (select count(*) as delivered, coalesce(sum(points_cost),0) as points from delivered),
  reward_events as (
    select reward_title, 1 as requested, 0 as delivered from requested
    union all select reward_title, 0, 1 from delivered
  ),
  top_rewards as (
    select reward_title as name, sum(requested) as requested, sum(delivered) as delivered
    from reward_events group by reward_title order by sum(delivered) desc, sum(requested) desc, reward_title limit 8
  ),
  operator_events as (
    select actor_id, 1 as credits, 0 as deliveries from current_purchases
    union all select actor_id, 0, 1 from delivered
  ),
  operator_totals as (
    select actor_id, sum(credits) as credits, sum(deliveries) as deliveries from operator_events group by actor_id
  ),
  operators as (
    select coalesce(nullif(btrim(p.display_name),''), 'Operador sin nombre') as name, o.credits, o.deliveries
    from operator_totals o left join public.profiles p on p.id = o.actor_id
    order by o.credits + o.deliveries desc, o.actor_id limit 20
  ),
  classified_purchases as (
    select
      cp.actor_id,
      cp.paid_amount,
      case
        when exists (
          select 1 from public.purchase_claim_tokens tok
          where tok.business_id = p_business and tok.transaction_id = cp.id
        ) then 'qr'
        when has_purchase_requests and exists (
          select 1 from public.purchase_requests pr
          where pr.business_id = p_business and pr.id = cp.request_id and pr.status = 'approved'
        ) then 'request'
        else 'other'
      end as channel
    from current_purchases cp
  ),
  reconciliation_rows as (
    select
      coalesce(nullif(btrim(p.display_name), ''), 'Operador sin nombre') as operator_name,
      coalesce(sum(cp.paid_amount) filter (where cp.channel = 'qr'), 0) as qr_revenue,
      count(*) filter (where cp.channel = 'qr')::bigint as qr_credits,
      coalesce(sum(cp.paid_amount) filter (where cp.channel = 'request'), 0) as request_revenue,
      count(*) filter (where cp.channel = 'request')::bigint as request_credits,
      coalesce(sum(cp.paid_amount), 0) as total_revenue
    from classified_purchases cp
    left join public.profiles p on p.id = cp.actor_id
    group by cp.actor_id, p.display_name
    order by total_revenue desc, operator_name, cp.actor_id
    limit 100
  ),
  daily as (
    select local_time::date as day, count(*) as credits, sum(paid_amount) as revenue from current_purchases group by local_time::date
  ),
  weekdays as (
    select extract(isodow from local_time)::integer as day, count(*) as credits
    from current_purchases group by extract(isodow from local_time)
  ),
  hours as (
    select extract(isodow from local_time)::integer as day, (extract(hour from local_time)::integer / 3) * 3 as hour,
      count(*) as credits from current_purchases group by 1, 2
  ),
  qr as (
    select count(*) as generated,
      count(*) filter (where t.claimed_at < end_at) as claimed,
      count(*) filter (where t.cancelled_at < end_at and t.claimed_at is null) as cancelled,
      count(*) filter (where t.expires_at <= end_at and t.claimed_at is null and t.cancelled_at is null) as expired
    from public.purchase_claim_tokens t where t.business_id = p_business and t.created_at >= start_at and t.created_at < end_at
  )
  select jsonb_build_object(
    'kpis', jsonb_build_object(
      'revenue', cc.revenue, 'ticket', cc.ticket, 'credits', cc.credits, 'clients', cc.clients,
      'repeat_clients', (select count(*) from customers where visits >= 2),
      'purchase_points', cc.purchase_points, 'achievement_points', bonus.points, 'achievement_claims', bonus.claims,
      'ranking_points', ranking_points,
      'points_spent', cohort.spent, 'points_delivered', ds.points,
      'requested', cohort.requested, 'delivered_from_requests', cohort.delivered, 'pending_from_requests', cohort.pending,
      'deliveries', ds.delivered,
      'pending_total', (select count(*) from public.reward_redemptions r where r.business_id = p_business and r.created_at < end_at
        and not exists (select 1 from public.reward_redemption_uses u where u.business_id = p_business and u.redemption_id = r.id and u.created_at < end_at))
    ),
    'previous', jsonb_build_object('revenue', pc.revenue, 'ticket', pc.ticket, 'credits', pc.credits, 'clients', pc.clients,
      'repeat_clients', (select count(*) from previous_customers where visits >= 2)),
    'recurrence', jsonb_build_array(
      (select count(*) from customers where visits = 1),
      (select count(*) from customers where visits between 2 and 3),
      (select count(*) from customers where visits >= 4)),
    'daily', (select jsonb_agg(jsonb_build_object('date', dates.day, 'credits', coalesce(d.credits,0), 'revenue', coalesce(d.revenue,0)) order by dates.day)
      from (select first_day + n as day from generate_series(0,p_days - 1) n) dates left join daily d on d.day = dates.day),
    'weekdays', (select jsonb_agg(coalesce(w.credits,0) order by n) from generate_series(1,7) n left join weekdays w on w.day = n),
    'heatmap', (select jsonb_agg(jsonb_build_object('day', d, 'hour', h, 'credits', coalesce(a.credits,0)) order by d,h)
      from generate_series(1,7) d cross join generate_series(0,21,3) h left join hours a on a.day = d and a.hour = h),
    'rewards', (select coalesce(jsonb_agg(to_jsonb(t) order by t.delivered desc,t.requested desc,t.name),'[]'::jsonb) from top_rewards t),
    'operators', (select coalesce(jsonb_agg(to_jsonb(o) order by o.credits + o.deliveries desc,o.name),'[]'::jsonb) from operators o),
    'qr', to_jsonb(qr),
    'purchase_audit', jsonb_build_object(
      'decisions', audit_decisions,
      'reconciliation', (select coalesce(jsonb_agg(to_jsonb(rec)), '[]'::jsonb) from reconciliation_rows rec)
    )
  ) into metrics
  from current_credit cc cross join previous_credit pc cross join bonus cross join cohort cross join delivered_summary ds cross join qr;

  return jsonb_build_object('business_id', p_business, 'loyalty_enabled', true, 'period_days', p_days,
    'currency', b.currency_code, 'timezone', b.timezone, 'start_date', first_day, 'end_date', today,
    'catalog', catalog, 'loyalty', metrics);
end;
$$;

revoke all on function private.business_metrics(uuid, integer) from public, anon, authenticated, service_role;

notify pgrst, 'reload schema';

commit;
