begin;
-- Explicit opt-in; legacy private avatars remain private.
alter table public.profiles add column if not exists ranking_avatar_visible boolean not null default false;
grant update (ranking_avatar_visible) on public.profiles to authenticated;
-- Only confirmed reward deliveries count, never purchase credits or reversals.
create or replace function private.ranking_redemption_rows(p_business uuid, p_tz text, p_start timestamp, p_end timestamp)
returns table(customer_id uuid, points_used bigint, visits bigint, rank_pos integer)
language sql stable security definer set search_path = '' as $$
  select r.customer_id, sum(r.points_cost)::bigint, count(*)::bigint,
    row_number() over (order by sum(r.points_cost) desc, min(u.created_at), r.customer_id)::integer
  from public.reward_redemptions r
  join public.reward_redemption_uses u on u.business_id = r.business_id and u.redemption_id = r.id
  where r.business_id = p_business
    and u.created_at >= (p_start at time zone p_tz)
    and u.created_at < (p_end at time zone p_tz)
  group by r.customer_id
  having sum(r.points_cost) > 0
$$;
revoke all on function private.ranking_redemption_rows(uuid,text,timestamp,timestamp) from public, anon, authenticated, service_role;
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

  with ranked as (
    select v.*, (v.customer_id = p_caller) as is_self,
      case when not coalesce(p.ranking_hidden,false) and nullif(btrim(p.ranking_nick),'') is not null then p.ranking_nick
        else coalesce(upper(left(nullif(btrim(p.display_name),''),1)) || '.' || case when btrim(p.display_name) ~ '\s' then ' ' || upper(left(regexp_replace(btrim(p.display_name), '^.*\s+', ''),1)) || '.' else '' end, 'Socio') end as label,
      e.frame, e.title, case when v.rank_pos <= 3 and p.ranking_avatar_visible and not p.ranking_hidden then o.id end as avatar_id
    from private.ranking_redemption_rows(p_business, p_tz, start_local, end_local) v
    join public.profiles p on p.id = v.customer_id
    left join public.achievement_equipment e on e.business_id = p_business and e.user_id = v.customer_id
    left join storage.objects o on o.bucket_id = 'user-avatars' and o.name = p.id::text || '/avatar.webp'
  )
  select
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'rank', r.rank_pos,
        'label', r.label,
        'points', r.points_used::text, 'frame', r.frame, 'title', r.title, 'avatar_url', case when r.avatar_id is not null then 'ranking-avatar:' || r.avatar_id::text end,
        'visits', r.visits,
        'is_self', r.is_self
      ) order by r.rank_pos asc)
      from ranked r where r.rank_pos <= 10
    ), '[]'::jsonb),
    (
      select jsonb_build_object(
        'rank', r.rank_pos,
        'label', r.label,
        'points', r.points_used::text, 'frame', r.frame, 'title', r.title, 'avatar_url', case when r.avatar_id is not null then 'ranking-avatar:' || r.avatar_id::text end,
        'visits', r.visits,
        'is_self', true
      )
      from ranked r where r.is_self limit 1
    )
  into entries, self_entry;

  return jsonb_build_object(
    'metric', 'redeemed_points',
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
  with ranked as (select * from private.ranking_redemption_rows(p_business, b.timezone, start_local, end_local)), prizes as (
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


-- Only the server-side avatar proxy can resolve the opaque object identifier.
create or replace function private.ranking_avatar_path(p_avatar uuid)
returns text language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o join public.profiles p on o.name = p.id::text || '/avatar.webp'
  where o.id = p_avatar and o.bucket_id = 'user-avatars'
    and p.ranking_avatar_visible and not p.ranking_hidden
$$;
create or replace function public.ranking_avatar_path(avatar_id uuid)
returns text language sql stable security invoker set search_path = '' as $$
  select private.ranking_avatar_path($1)
$$;
revoke all on function private.ranking_avatar_path(uuid), public.ranking_avatar_path(uuid) from public, anon, authenticated, service_role;
grant usage on schema private to service_role;
grant execute on function private.ranking_avatar_path(uuid), public.ranking_avatar_path(uuid) to service_role;

notify pgrst, 'reload schema';
commit;

