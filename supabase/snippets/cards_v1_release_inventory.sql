-- Cards V1 operational review. Run only from an authorized SQL editor.
-- Read-only aggregates; no customer identifiers, emails, tokens or row changes.
begin read only;
set local statement_timeout = '15s';
set local lock_timeout = '2s';

select b.slug,
  count(t.id) filter (where t.entry_type = 'credit' and not exists (
    select 1 from public.point_transactions r where r.business_id = b.id and r.reverses_id = t.id
  )) as valid_credits,
  count(t.id) filter (where t.entry_type = 'reversal') as reversals,
  min(t.created_at) as first_movement_at,
  max(t.created_at) as last_movement_at
from public.businesses b
left join public.point_transactions t on t.business_id = b.id
group by b.id, b.slug order by b.slug;

-- Compare independent ledger totals with the canonical balance. A negative
-- balance (e.g. a reversal after redemption) is a review signal, not permission
-- to edit a balance. Never print individual customer identifiers in the report.
with movements as (
  select business_id, customer_id, points_delta::numeric as delta from public.point_transactions
  union all select business_id, customer_id, points_awarded::numeric from public.achievement_point_claims
  union all select business_id, customer_id, points_awarded::numeric from public.ranking_period_awards
  union all select business_id, customer_id, -points_cost::numeric from public.reward_redemptions
), independent as (
  select business_id, customer_id, sum(delta) as expected from movements group by business_id, customer_id
), balances as (
  select i.business_id, i.expected, private.reward_balance(i.business_id, i.customer_id) as actual from independent i
)
select b.slug, count(x.business_id) as customer_balances,
  count(*) filter (where x.expected is distinct from x.actual) as mismatched_balances,
  count(*) filter (where x.actual < 0) as negative_balances_for_review,
  coalesce(sum(x.expected),0) as expected_points_total,
  coalesce(sum(x.actual),0) as canonical_points_total
from public.businesses b left join balances x on x.business_id = b.id
group by b.id, b.slug order by b.slug;

select b.slug, count(r.id) as requested_rewards,
  count(u.redemption_id) as delivered_rewards,
  count(r.id) filter (where u.redemption_id is null) as pending_rewards
from public.businesses b left join public.reward_redemptions r on r.business_id = b.id
left join public.reward_redemption_uses u on u.redemption_id = r.id
group by b.id, b.slug order by b.slug;

commit;
