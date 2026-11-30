-- STAGING ONLY: transactional synthetic fixtures. Do not execute against live Cards.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public,extensions,pg_catalog;
select no_plan();

insert into auth.users(id,email,email_confirmed_at) values
 ('d2100000-1111-4111-8111-111111111111','ranking-admin@example.invalid',now()),
 ('d2100000-2222-4222-8222-222222222222','ranking-staff@example.invalid',now()),
 ('d2100000-3333-4333-8333-333333333333','ranking-customer@example.invalid',now());
insert into public.businesses(id,name,slug,timezone) values
 ('d2200000-1111-4111-8111-111111111111','Ranking test','ranking-release-test','America/Argentina/Cordoba'),
 ('d2200000-2222-4222-8222-222222222222','Ranking catalog','ranking-catalog-test','America/Argentina/Cordoba');
update public.business_entitlements set loyalty_enabled = true where business_id = 'd2200000-1111-4111-8111-111111111111';
insert into public.loyalty_settings(business_id,currency_per_point,points_enabled) values
 ('d2200000-1111-4111-8111-111111111111',100,true);
insert into public.business_memberships(business_id,user_id,role) values
 ('d2200000-1111-4111-8111-111111111111','d2100000-1111-4111-8111-111111111111','admin'),
 ('d2200000-1111-4111-8111-111111111111','d2100000-2222-4222-8222-222222222222','staff');
insert into public.loyalty_ranking_settings(business_id,weekly_enabled) values ('d2200000-1111-4111-8111-111111111111',true);
select set_config('test.ranking_previous_week',to_char(date_trunc('week',now() at time zone 'America/Argentina/Cordoba')-interval '7 days','IYYY-"W"IW'),true);
select set_config('test.ranking_previous_month',to_char(date_trunc('month',now() at time zone 'America/Argentina/Cordoba')-interval '1 month','YYYY-MM'),true);

-- One real purchase date in the closed week. Two tickets on the same local day.
-- The date is safely before today regardless of the day the suite runs.
insert into public.point_transactions(business_id,customer_id,customer_code,actor_id,actor_role,entry_type,paid_amount,currency_per_point,points_delta,request_id,created_at,reference)
select 'd2200000-1111-4111-8111-111111111111',p.id,p.customer_code,'d2100000-2222-4222-8222-222222222222','staff','credit',1000,100,10,gen_random_uuid(),
 (date_trunc('week',now() at time zone 'America/Argentina/Cordoba')-interval '7 days'+h*interval '1 hour') at time zone 'America/Argentina/Cordoba','ranking fixture'
from public.profiles p cross join (values (20),(21)) as hours(h) where p.id='d2100000-3333-4333-8333-333333333333';

-- Two actual deliveries and one unconfirmed voucher; only deliveries rank.
insert into public.reward_redemptions(id,business_id,customer_id,request_id,points_cost,discount_amount,created_at)
select gen_random_uuid(),'d2200000-1111-4111-8111-111111111111','d2100000-3333-4333-8333-333333333333',gen_random_uuid(),n,100,
 (date_trunc('week',now() at time zone 'America/Argentina/Cordoba')-interval '7 days') at time zone 'America/Argentina/Cordoba'
from (values (10),(20),(99)) costs(n);
insert into public.reward_redemption_uses(redemption_id,business_id,actor_id,request_id,purchase_total,applied_discount,reference,created_at)
select id,business_id,'d2100000-2222-4222-8222-222222222222',gen_random_uuid(),1000,100,'fixture',created_at+interval '1 hour'
from public.reward_redemptions where business_id='d2200000-1111-4111-8111-111111111111' and points_cost<99;
select ok(not has_table_privilege('authenticated','public.ranking_period_closures','SELECT,INSERT,UPDATE,DELETE'),'Closure table closed to clients');
select ok(not has_function_privilege('anon','public.close_ranking_period(uuid,text,text)','EXECUTE'),'Anonymous cannot close a ranking');
select set_config('request.jwt.claims','{"sub":"d2100000-3333-4333-8333-333333333333","role":"authenticated"}',true);
set local role authenticated;
select is(public.get_business_ranking('d2200000-1111-4111-8111-111111111111','weekly')->'previous','null'::jsonb,'Customer receives no admin previous snapshot');
select throws_ok($$select public.close_ranking_period('d2200000-1111-4111-8111-111111111111','weekly',current_setting('test.ranking_previous_week'))$$,'PT403','business_access_denied','Customer cannot close');
reset role;

select set_config('request.jwt.claims','{"sub":"d2100000-2222-4222-8222-222222222222","role":"authenticated"}',true);
set local role authenticated;
select throws_ok($$select public.close_ranking_period('d2200000-1111-4111-8111-111111111111','weekly',current_setting('test.ranking_previous_week'))$$,'PT403','business_access_denied','Staff cannot close');
reset role;

select set_config('request.jwt.claims','{"sub":"d2100000-1111-4111-8111-111111111111","role":"authenticated"}',true);
set local role authenticated;
select is(public.get_business_ranking('d2200000-1111-4111-8111-111111111111','weekly')->'previous'->>'period_key',current_setting('test.ranking_previous_week'),'Admin weekly read has no ambiguity');
select is(public.get_business_ranking('d2200000-1111-4111-8111-111111111111','monthly')->'previous'->>'period_key',current_setting('test.ranking_previous_month'),'Admin monthly read has no ambiguity');
select is(public.get_business_ranking('d2200000-1111-4111-8111-111111111111','weekly')->'previous'->'entries'->0->>'visits','2','Two confirmed redemptions count');
select is(public.get_business_ranking('d2200000-1111-4111-8111-111111111111','weekly')->'previous'->'entries'->0->>'points','30','Ranking uses only confirmed redemption costs');
select throws_ok($$select public.get_business_ranking('d2200000-1111-4111-8111-111111111111','other')$$,'PT400','invalid_ranking_period','Invalid period rejected');
select throws_ok($$select public.close_ranking_period('d2200000-1111-4111-8111-111111111111','weekly','2000-W01')$$,'PT409','ranking_period_changed','Stale reviewed period does not close another period');
select throws_ok($$select public.award_ranking_winners('d2200000-1111-4111-8111-111111111111','weekly')$$,'PT409','ranking_update_required','Old client must upgrade before closing');
select is(public.close_ranking_period('d2200000-1111-4111-8111-111111111111','weekly',current_setting('test.ranking_previous_week'))->>'newly_awarded','1','Close awards the eligible winner once');
select is(public.close_ranking_period('d2200000-1111-4111-8111-111111111111','weekly',current_setting('test.ranking_previous_week'))->>'newly_awarded','0','Retry is idempotent');
select is(public.get_business_ranking('d2200000-1111-4111-8111-111111111111','weekly')->>'previous_closed','true','Admin sees definitive closure');
reset role;

-- A later reversal changes live purchase-based progress but does not re-open
-- the historical award or mutate the ledger.
insert into public.point_transactions(business_id,customer_id,customer_code,actor_id,actor_role,entry_type,paid_amount,currency_per_point,points_delta,request_id,reverses_id,reason,reference)
select business_id,customer_id,customer_code,'d2100000-1111-4111-8111-111111111111','admin','reversal',paid_amount,currency_per_point,-points_delta,gen_random_uuid(),id,'Ranking fixture reversal',reference
from public.point_transactions where business_id='d2200000-1111-4111-8111-111111111111' and entry_type='credit';
set local role authenticated;
select is(public.close_ranking_period('d2200000-1111-4111-8111-111111111111','weekly',current_setting('test.ranking_previous_week'))->>'newly_awarded','0','Later reversal does not reopen awards');
reset role;
select is((select count(*) from public.ranking_period_awards where business_id='d2200000-1111-4111-8111-111111111111'),1::bigint,'Exactly one immutable payout remains');
select is((select count(*) from public.ranking_period_closures where business_id='d2200000-1111-4111-8111-111111111111'),1::bigint,'Exactly one closure remains');
update public.loyalty_ranking_settings set weekly_enabled=false where business_id='d2200000-1111-4111-8111-111111111111';
set local role authenticated;
select is(public.get_business_ranking('d2200000-1111-4111-8111-111111111111','weekly')->'current','null'::jsonb,'Disabled week returns no leaderboard');
select throws_ok($$select public.close_ranking_period('d2200000-1111-4111-8111-111111111111','weekly',current_setting('test.ranking_previous_week'))$$,'PT403','ranking_disabled','Disabled week cannot pay awards');
reset role;
update public.loyalty_ranking_settings set weekly_enabled=true where business_id='d2200000-1111-4111-8111-111111111111';
update public.loyalty_ranking_settings set monthly_enabled=false where business_id='d2200000-1111-4111-8111-111111111111';
set local role authenticated;
select is(public.get_business_ranking('d2200000-1111-4111-8111-111111111111','monthly')->'current','null'::jsonb,'Disabled month returns no leaderboard');
select throws_ok($$select public.close_ranking_period('d2200000-1111-4111-8111-111111111111','monthly',current_setting('test.ranking_previous_month'))$$,'PT403','ranking_disabled','Disabled month cannot pay awards');
reset role;
update public.loyalty_ranking_settings set monthly_enabled=true where business_id='d2200000-1111-4111-8111-111111111111';
set local role authenticated;
select is(public.close_ranking_period('d2200000-1111-4111-8111-111111111111','monthly',current_setting('test.ranking_previous_month'))->>'newly_awarded',case when (select count(*) from jsonb_array_elements(public.get_business_ranking('d2200000-1111-4111-8111-111111111111','monthly')->'previous'->'entries')) > 0 then '1' else '0' end,'Month records a definitive closure using its own period');
select is(public.get_business_ranking('d2200000-1111-4111-8111-111111111111','monthly')->>'previous_closed','true','Empty closure is visible as closed');
reset role;
-- The catalog-only tenant has no ranking. A separate loyalty configuration
-- with an old payout must be treated as closed without changing that payout.
set local role authenticated;
select throws_ok($$select public.get_business_ranking('d2200000-2222-4222-8222-222222222222','weekly')$$,'PT403','loyalty_unavailable','Catalog-only plan does not expose ranking');
reset role;
update public.business_entitlements set loyalty_enabled=true where business_id='d2200000-2222-4222-8222-222222222222';
insert into public.loyalty_settings(business_id,currency_per_point,points_enabled) values ('d2200000-2222-4222-8222-222222222222',100,true);
insert into public.loyalty_ranking_settings(business_id,weekly_enabled) values ('d2200000-2222-4222-8222-222222222222',true);
insert into public.ranking_period_awards(business_id,customer_id,period_kind,period_key,rank_position,points_awarded,awarded_by)
values ('d2200000-2222-4222-8222-222222222222','d2100000-3333-4333-8333-333333333333','weekly',current_setting('test.ranking_previous_week'),1,250,'d2100000-1111-4111-8111-111111111111');
set local role authenticated;
select is(public.get_business_ranking('d2200000-2222-4222-8222-222222222222','weekly')->>'is_admin','false','Admin of another tenant sees only the customer projection');
select throws_ok($$select public.close_ranking_period('d2200000-2222-4222-8222-222222222222','weekly',current_setting('test.ranking_previous_week'))$$,'PT403','business_access_denied','Admin of another tenant cannot close');
reset role;
insert into public.business_memberships(business_id,user_id,role) values ('d2200000-2222-4222-8222-222222222222','d2100000-1111-4111-8111-111111111111','admin');
set local role authenticated;
select is(public.get_business_ranking('d2200000-2222-4222-8222-222222222222','weekly')->>'previous_closed','true','Existing legacy payout is already closed');
select is(public.close_ranking_period('d2200000-2222-4222-8222-222222222222','weekly',current_setting('test.ranking_previous_week'))->>'newly_awarded','0','Legacy payout is not retried');
reset role;
select is((select count(*) from public.ranking_period_awards where business_id='d2200000-2222-4222-8222-222222222222'),1::bigint,'Legacy award remains exactly once');
-- A monthly winner receives the collectible even when the monetary points prize is zero.
update public.loyalty_ranking_settings set monthly_top1_points=0,monthly_top2_points=0,monthly_top3_points=0 where business_id='d2200000-2222-4222-8222-222222222222';
insert into public.reward_redemptions(id,business_id,customer_id,request_id,points_cost,discount_amount,created_at)
values ('d2300000-1111-4111-8111-111111111111','d2200000-2222-4222-8222-222222222222','d2100000-3333-4333-8333-333333333333',gen_random_uuid(),30,100,(date_trunc('month',now() at time zone 'America/Argentina/Cordoba')-interval '1 month') at time zone 'America/Argentina/Cordoba');
insert into public.reward_redemption_uses(redemption_id,business_id,actor_id,request_id,purchase_total,applied_discount,reference,created_at)
select id,business_id,'d2100000-1111-4111-8111-111111111111',gen_random_uuid(),1000,100,'monthly fixture',created_at+interval '1 hour' from public.reward_redemptions where id='d2300000-1111-4111-8111-111111111111';
set local role authenticated;
select is(public.close_ranking_period('d2200000-2222-4222-8222-222222222222','monthly',current_setting('test.ranking_previous_month'))->>'newly_awarded','0','Zero point month closes without minting points');
select is(public.close_ranking_period('d2200000-2222-4222-8222-222222222222','monthly',current_setting('test.ranking_previous_month'))->>'newly_awarded','0','Retry remains idempotent');
reset role;
select is((select count(*) from public.ranking_monthly_cosmetics where business_id='d2200000-2222-4222-8222-222222222222'),1::bigint,'One monthly collectible awarded');
select set_config('request.jwt.claims','{"sub":"d2100000-3333-4333-8333-333333333333","role":"authenticated"}',true);
set local role authenticated;
select is(public.equip_achievement('d2200000-2222-4222-8222-222222222222','monthly_top_1','monthly_top_1')->>'frame','monthly_top_1','Winner equips exclusive frame');
select throws_ok($$select public.equip_achievement('d2200000-2222-4222-8222-222222222222','monthly_top_2','monthly_top_2')$$,'PT403','reward_locked','Wrong rank remains locked');
reset role;
-- Historical recovery: close older months in order without duplicate awards.
select set_config('test.ranking_oldest_month',to_char(date_trunc('month',now() at time zone 'America/Argentina/Cordoba')-interval '3 months','YYYY-MM'),true);
select set_config('test.ranking_next_month',to_char(date_trunc('month',now() at time zone 'America/Argentina/Cordoba')-interval '2 months','YYYY-MM'),true);
update public.loyalty_ranking_settings set monthly_top1_points=250 where business_id='d2200000-2222-4222-8222-222222222222';
insert into public.reward_redemptions(id,business_id,customer_id,request_id,points_cost,discount_amount,created_at)
select gen_random_uuid(),'d2200000-2222-4222-8222-222222222222','d2100000-3333-4333-8333-333333333333',gen_random_uuid(),30,100,
 (date_trunc('month',now() at time zone 'America/Argentina/Cordoba')-n*interval '1 month') at time zone 'America/Argentina/Cordoba'
from (values (3),(2)) as months(n);
insert into public.reward_redemption_uses(redemption_id,business_id,actor_id,request_id,purchase_total,applied_discount,reference,created_at)
select id,business_id,'d2100000-1111-4111-8111-111111111111',gen_random_uuid(),1000,100,'historical fixture',created_at+interval '1 hour'
from public.reward_redemptions where business_id='d2200000-2222-4222-8222-222222222222'
  and created_at < ((date_trunc('month',now() at time zone 'America/Argentina/Cordoba')-interval '1 month') at time zone 'America/Argentina/Cordoba');
set local role authenticated;
select is(public.get_business_ranking('d2200000-2222-4222-8222-222222222222','monthly')->'pending_months','[]'::jsonb,'Customer does not see historical pending months');
reset role;
select set_config('request.jwt.claims','{"sub":"d2100000-1111-4111-8111-111111111111","role":"authenticated"}',true);
set local role authenticated;
select is(jsonb_array_length(public.get_business_ranking('d2200000-2222-4222-8222-222222222222','monthly')->'pending_months'),2,'Two historical months pending');
select is(public.get_business_ranking('d2200000-2222-4222-8222-222222222222','monthly')->'previous'->>'period_key',current_setting('test.ranking_oldest_month'),'Oldest month reviewed first');
select throws_ok($$select public.close_ranking_period('d2200000-2222-4222-8222-222222222222','monthly',current_setting('test.ranking_next_month'))$$,'PT409','ranking_period_changed','Cannot skip the reviewed period');
select is(public.close_ranking_period('d2200000-2222-4222-8222-222222222222','monthly',current_setting('test.ranking_oldest_month'))->>'newly_awarded','1','Historical winner awarded');
select is(public.close_ranking_period('d2200000-2222-4222-8222-222222222222','monthly',current_setting('test.ranking_oldest_month'))->>'newly_awarded','0','Historical retry is idempotent');
select is(public.get_business_ranking('d2200000-2222-4222-8222-222222222222','monthly')->'previous'->>'period_key',current_setting('test.ranking_next_month'),'Next pending month is available');
select is(public.close_ranking_period('d2200000-2222-4222-8222-222222222222','monthly',current_setting('test.ranking_next_month'))->>'newly_awarded','1','Second historical winner awarded');
reset role;
select is((select count(*) from public.ranking_monthly_cosmetics where business_id='d2200000-2222-4222-8222-222222222222'),3::bigint,'Exactly one cosmetic per winning month');
select * from finish();
rollback;
