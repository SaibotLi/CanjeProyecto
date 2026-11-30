-- Lower monthly rewards and make weekly ranking opt-in.
-- Existing businesses keep their configured rules, except Valhalla Space.
begin;
alter table public.loyalty_ranking_settings alter column weekly_enabled set default false;
alter table public.loyalty_ranking_settings alter column monthly_top1_points set default 250;
alter table public.loyalty_ranking_settings alter column monthly_top2_points set default 150;
alter table public.loyalty_ranking_settings alter column monthly_top3_points set default 75;

insert into public.loyalty_ranking_settings (business_id, weekly_enabled, monthly_top1_points, monthly_top2_points, monthly_top3_points, monthly_prize_note)
select id, false, 250,150,75,'Top 1: 250 PTS | Top 2: 150 PTS | Top 3: 75 PTS'
from public.businesses where slug='valhalla-space'
on conflict (business_id) do update set weekly_enabled=excluded.weekly_enabled,
monthly_top1_points=excluded.monthly_top1_points, monthly_top2_points=excluded.monthly_top2_points,
monthly_top3_points=excluded.monthly_top3_points, monthly_prize_note=excluded.monthly_prize_note;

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
    s.business_id := p_business; s.enabled := true; s.monthly_enabled := true; s.weekly_enabled := false;
    s.monthly_top1_points := 250; s.monthly_top2_points := 150; s.monthly_top3_points := 75;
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
  we boolean := coalesce((p_settings->>'weekly_enabled')::boolean, false);
  mt1 integer := coalesce((p_settings->>'monthly_top1_points')::integer, 250);
  mt2 integer := coalesce((p_settings->>'monthly_top2_points')::integer, 150);
  mt3 integer := coalesce((p_settings->>'monthly_top3_points')::integer, 75);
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
