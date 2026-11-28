-- Read-only launch review for the authorized Supabase SQL editor.
-- No row contents, personal identifiers, function bodies or raw query texts.
-- This is an inventory, not a benchmark or an automatic migration.
begin read only;
set local statement_timeout = '15s';
set local lock_timeout = '2s';

-- Missing relations, RLS and effective direct privileges (including column
-- grants and inherited/PUBLIC privileges). Expected: present=true, rls=true,
-- all direct_access_* = false. Never "fix" an RPC by granting table access.
with expected(name) as (
  values ('point_transactions'), ('achievement_point_claims'),
         ('reward_redemptions'), ('reward_redemption_uses'),
         ('purchase_claim_tokens'), ('achievement_manual_awards'),
         ('ranking_period_awards'),
         ('ranking_period_closures')
), relations as (
  select e.name, c.oid, c.relrowsecurity
  from expected e
  left join pg_catalog.pg_class c on c.oid = pg_catalog.to_regclass('public.' || e.name)
)
select name, oid is not null as present, relrowsecurity as rls,
  case when oid is not null then
    pg_catalog.has_table_privilege('anon', oid, 'SELECT,INSERT,UPDATE,DELETE')
    or pg_catalog.has_any_column_privilege('anon', oid, 'SELECT,INSERT,UPDATE')
  end as direct_access_anon,
  case when oid is not null then
    pg_catalog.has_table_privilege('authenticated', oid, 'SELECT,INSERT,UPDATE,DELETE')
    or pg_catalog.has_any_column_privilege('authenticated', oid, 'SELECT,INSERT,UPDATE')
  end as direct_access_authenticated
from relations order by name;

-- These non-economic settings/equipment tables have intentional scoped
-- SELECT policies. The invariant here is RLS and no direct writes.
select c.relname as relation, c.relrowsecurity as rls,
  pg_catalog.has_table_privilege('authenticated', c.oid, 'INSERT,UPDATE,DELETE')
    or pg_catalog.has_any_column_privilege('authenticated', c.oid, 'INSERT,UPDATE')
    as direct_write_authenticated,
  pg_catalog.has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE')
    or pg_catalog.has_any_column_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE')
    as direct_access_anon
from pg_catalog.pg_class c
where c.oid in (pg_catalog.to_regclass('public.achievement_settings'),
                pg_catalog.to_regclass('public.achievement_equipment'))
order by c.relname;

-- Function properties only. For these known RPCs, public wrappers must
-- be invoker; private implementations definer. Both use empty search_path,
-- and unauthenticated execution is denied. This is not a role-behavior test.
with expected(name) as (
  values ('achievement_profile'), ('equip_achievement'), ('claim_achievement_bonus'),
         ('award_manual_achievement'), ('business_metrics'), ('credit_points'),
         ('reverse_credit'), ('claim_reward'), ('use_reward_voucher'),
         ('create_purchase_claim_qr'), ('get_purchase_claim_status'),
         ('cancel_purchase_claim_qr'), ('claim_purchase_qr'), ('get_business_ranking'),
         ('close_ranking_period'), ('award_ranking_winners')
), schemas(name) as (values ('public'), ('private'))
select s.name as schema_name, e.name as rpc,
  p.oid is not null as present,
  pg_catalog.pg_get_function_identity_arguments(p.oid) as signature,
  p.prosecdef as security_definer,
  case when p.oid is not null then exists (
    select 1 from pg_catalog.pg_options_to_table(p.proconfig) o
    where o.option_name = 'search_path' and o.option_value in ('', '""')
  ) end as empty_search_path,
  case when p.oid is not null then pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE') end as anon_execute,
  case when p.oid is not null then pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE') end as authenticated_execute
from expected e cross join schemas s
left join pg_catalog.pg_namespace n on n.nspname = s.name
left join pg_catalog.pg_proc p on p.pronamespace = n.oid and p.proname = e.name
order by s.name,e.name,signature;

-- Statistics are cumulative estimates. A zero scan count alone does NOT
-- justify removing an index. Save two observations over a representative
-- period; confirm hot queries and plans in an isolated hosted environment.
select relname as relation, n_live_tup as estimated_rows,
  seq_scan, idx_scan, n_dead_tup as estimated_dead_rows,
  pg_catalog.pg_total_relation_size(relid) as total_bytes,
  last_autoanalyze
from pg_catalog.pg_stat_user_tables
where schemaname = 'public' and relname in (
  'point_transactions','achievement_point_claims','reward_redemptions',
  'reward_redemption_uses','purchase_claim_tokens','achievement_manual_awards',
  'ranking_period_awards','ranking_period_closures','menu_items','menu_categories'
)
order by total_bytes desc;

select relname as relation, indexrelname as index_name, idx_scan,
  pg_catalog.pg_relation_size(indexrelid) as index_bytes
from pg_catalog.pg_stat_user_indexes
where schemaname = 'public' and relname in (
  'point_transactions','achievement_point_claims','reward_redemptions',
  'reward_redemption_uses','purchase_claim_tokens','achievement_manual_awards',
  'ranking_period_awards','ranking_period_closures','menu_items','menu_categories'
)
order by relation,index_name;

commit;
