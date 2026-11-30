begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public,extensions,pg_catalog;
select no_plan();

-- Transactional synthetic fixtures; run only in a local disposable database.
insert into auth.users(id,email,email_confirmed_at) values
('d1100000-1111-4111-8111-111111111111','phase1-admin@example.invalid',now()),
('d1100000-2222-4222-8222-222222222222','phase1-staff@example.invalid',now()),
('d1100000-3333-4333-8333-333333333333','phase1-customer@example.invalid',now()),
('d1100000-4444-4444-8444-444444444444','phase1-empty@example.invalid',now());
insert into public.businesses(id,name,slug,timezone) values
('d1200000-1111-4111-8111-111111111111','Phase 1 test','phase-one-test','America/Argentina/Cordoba'),
('d1200000-2222-4222-8222-222222222222','Catalog test','catalog-phase-test','America/Argentina/Cordoba');
update public.business_entitlements set loyalty_enabled = true where business_id = 'd1200000-1111-4111-8111-111111111111';
insert into public.loyalty_settings (business_id,currency_per_point,points_enabled)
values ('d1200000-1111-4111-8111-111111111111',100,true);
insert into public.business_memberships (business_id,user_id,role) values
('d1200000-1111-4111-8111-111111111111','d1100000-1111-4111-8111-111111111111','admin'),
('d1200000-1111-4111-8111-111111111111','d1100000-2222-4222-8222-222222222222','staff'),
('d1200000-2222-4222-8222-222222222222','d1100000-2222-4222-8222-222222222222','admin');
insert into public.achievement_settings (business_id,enabled,quiet_end,active_ids)
values ('d1200000-1111-4111-8111-111111111111',true,24,
array['account_verified','first','second_visit','three_visits','regular','ten_visits','streak_4_weeks','quiet','first_redemption','follow_ig','story_mention','rank_gold']);
select is((select regular_goal from public.achievement_settings where business_id='d1200000-1111-4111-8111-111111111111'),5,'New commerce defaults to five purchase dates');

-- Four consecutive local Mondays, one earlier separated week, plus a
-- duplicate whose UTC date differs. A sixth date is reversed and must not count.
with dates as (
  select date_trunc('week',now() at time zone 'America/Argentina/Cordoba') - n * interval '1 week' + interval '20 hours 30 minutes' as stamp
  from generate_series(1,4) n
  union all
  select date_trunc('week',now() at time zone 'America/Argentina/Cordoba') - interval '6 weeks' + interval '20 hours 30 minutes'
  union all
  select date_trunc('week',now() at time zone 'America/Argentina/Cordoba') - interval '1 week' + interval '21 hours 30 minutes'
  union all
  select date_trunc('week',now() at time zone 'America/Argentina/Cordoba') - interval '1 week' + interval '1 day 18 hours'
)
insert into public.point_transactions(business_id,customer_id,customer_code,actor_id,actor_role,entry_type,paid_amount,currency_per_point,points_delta,request_id,created_at,reference)
select 'd1200000-1111-4111-8111-111111111111',p.id,p.customer_code,'d1100000-2222-4222-8222-222222222222','staff','credit',1000,100,10,gen_random_uuid(),
  dates.stamp at time zone 'America/Argentina/Cordoba',case when extract(isodow from dates.stamp)=2 then 'to reverse' else null end
from public.profiles p cross join dates where p.id='d1100000-3333-4333-8333-333333333333';
insert into public.point_transactions(business_id,customer_id,customer_code,actor_id,actor_role,entry_type,paid_amount,currency_per_point,points_delta,request_id,reverses_id,reason,reference)
select business_id,customer_id,customer_code,'d1100000-1111-4111-8111-111111111111','admin','reversal',paid_amount,currency_per_point,-points_delta,gen_random_uuid(),id,'Test reversal',reference
from public.point_transactions where business_id='d1200000-1111-4111-8111-111111111111' and reference='to reverse';

select set_config('test.customer_code',(select customer_code from public.profiles where id='d1100000-3333-4333-8333-333333333333'),true);
select set_config('test.staff_code',(select customer_code from public.profiles where id='d1100000-2222-4222-8222-222222222222'),true);
-- A customer with a grandfathered quiet frame must receive it only once
-- after quiet becomes a catalog frame in the additive Lunático migration.
insert into public.achievement_legacy_frames(business_id,user_id,frame_id)
values ('d1200000-1111-4111-8111-111111111111','d1100000-3333-4333-8333-333333333333','quiet');
select set_config('request.jwt.claims','{"sub":"d1100000-3333-4333-8333-333333333333","role":"authenticated"}',true);
set local role authenticated;
select is((public.achievement_profile('d1200000-1111-4111-8111-111111111111')->>'visits')::integer,5,'One local date per purchase day; reversed credit excluded');
select is((public.achievement_profile('d1200000-1111-4111-8111-111111111111')->>'quiet_visits')::integer,5,'Real local hour and weekday determine quiet visits');
select is((select count(*) from jsonb_array_elements_text(public.achievement_profile('d1200000-1111-4111-8111-111111111111')->'frame_unlocked') as frame(id) where frame.id='quiet'),1::bigint,'Lunático is unlocked once, including legacy frames');
select is(public.equip_achievement('d1200000-1111-4111-8111-111111111111','quiet','quiet')->>'frame','quiet','Lunático is equippable after qualifying quiet dates');
select is((public.achievement_profile('d1200000-1111-4111-8111-111111111111')->'progress'->>'streak_4_weeks')::integer,4,'Four consecutive Monday-Sunday weeks');
select lives_ok($$select public.claim_achievement_bonus('d1200000-1111-4111-8111-111111111111','account_verified')$$,'Account bonus after confirmed purchase');
select lives_ok($$select public.claim_achievement_bonus('d1200000-1111-4111-8111-111111111111','account_verified')$$,'Repeated claim stays idempotent');
select is((public.achievement_profile('d1200000-1111-4111-8111-111111111111')->>'visits')::integer,5,'Bonus does not create a purchase date');
select is(public.equip_achievement('d1200000-1111-4111-8111-111111111111','regular','regular')->>'frame','regular','Five dates unlock bronze');
select is(public.equip_achievement('d1200000-1111-4111-8111-111111111111','first','first')->>'frame','first','First unlocks comic frame');
select is(public.equip_achievement('d1200000-1111-4111-8111-111111111111','regular','regular')->>'frame','regular','Restore bronze');
select throws_ok($$select public.business_metrics('d1200000-1111-4111-8111-111111111111',90)$$,'PT403','business_admin_required','Customer cannot read admin metrics');
reset role;

insert into public.reward_redemptions(id,business_id,customer_id,request_id,points_cost,discount_amount,reward_title)
values
('d1300000-1111-4111-8111-111111111111','d1200000-1111-4111-8111-111111111111','d1100000-3333-4333-8333-333333333333',gen_random_uuid(),35,1000,'Test delivered'),
('d1300000-2222-4222-8222-222222222222','d1200000-1111-4111-8111-111111111111','d1100000-3333-4333-8333-333333333333',gen_random_uuid(),35,1000,'Test pending');
set local role authenticated;
select is((public.achievement_profile('d1200000-1111-4111-8111-111111111111')->'progress'->>'first_redemption')::integer,0,'Pending vouchers do not unlock first redemption');
select is(public.achievement_profile('d1200000-1111-4111-8111-111111111111')->>'frame','regular','Spending points does not remove bronze');
reset role;
insert into public.reward_redemption_uses(redemption_id,business_id,actor_id,request_id,purchase_total,applied_discount,reference)
values ('d1300000-1111-4111-8111-111111111111','d1200000-1111-4111-8111-111111111111','d1100000-2222-4222-8222-222222222222',gen_random_uuid(),1500,1000,'Test delivery');
set local role authenticated;
select is((public.achievement_profile('d1200000-1111-4111-8111-111111111111')->'progress'->>'first_redemption')::integer,1,'Delivered voucher unlocks first redemption');
reset role;

select set_config('request.jwt.claims','{"sub":"d1100000-4444-4444-8444-444444444444","role":"authenticated"}',true);
set local role authenticated;
select throws_ok($$select public.claim_achievement_bonus('d1200000-1111-4111-8111-111111111111','account_verified')$$,'PT403','achievement_not_unlocked','Verified account cannot claim before a purchase');
reset role;

select set_config('request.jwt.claims','{"sub":"d1100000-2222-4222-8222-222222222222","role":"authenticated"}',true);
set local role authenticated;
select throws_ok(format('select public.award_manual_achievement(%L,%L,%L)','d1200000-1111-4111-8111-111111111111',current_setting('test.staff_code'),'follow_ig'),'PT403','self_award_forbidden','Staff cannot approve own account');
select is((public.award_manual_achievement('d1200000-1111-4111-8111-111111111111',current_setting('test.customer_code'),'follow_ig')->>'already_awarded')::boolean,false,'Staff verifies a customer manual achievement');
select is((public.award_manual_achievement('d1200000-1111-4111-8111-111111111111',current_setting('test.customer_code'),'follow_ig')->>'already_awarded')::boolean,true,'Repeat manual approval is idempotent');
select throws_ok($$select public.business_metrics('d1200000-1111-4111-8111-111111111111',90)$$,'PT403','business_admin_required','Staff cannot read metrics');
select is(public.business_metrics('d1200000-2222-4222-8222-222222222222',7)->'loyalty','null'::jsonb,'Carta Digital returns no economic metrics');
reset role;

select set_config('request.jwt.claims','{"sub":"d1100000-1111-4111-8111-111111111111","role":"authenticated"}',true);
set local role authenticated;
select throws_ok($$select public.business_metrics('d1200000-2222-4222-8222-222222222222',30)$$,'PT403','business_admin_required','Other commerce denied');
select throws_ok($$select public.business_metrics('d1200000-1111-4111-8111-111111111111',8)$$,'PT400','invalid_metrics_period','Only supported periods');
select is((public.business_metrics('d1200000-1111-4111-8111-111111111111',90)->'loyalty'->'kpis'->>'credits')::integer,6,'Six non-reversed credits');
select is((public.business_metrics('d1200000-1111-4111-8111-111111111111',90)->'loyalty'->'kpis'->>'revenue')::numeric,6000::numeric,'Recorded revenue excludes reversed credit');
select is((public.business_metrics('d1200000-1111-4111-8111-111111111111',90)->'loyalty'->'kpis'->>'purchase_points')::integer,60,'Points from purchases only');
select is((public.business_metrics('d1200000-1111-4111-8111-111111111111',90)->'loyalty'->'kpis'->>'achievement_points')::integer,15,'One account bonus reported separately');
select is(public.business_metrics('d1200000-1111-4111-8111-111111111111',90)->'loyalty'->'recurrence','[0,0,1]'::jsonb,'Five purchase dates place one customer in 4+ cohort');
select is((public.business_metrics('d1200000-1111-4111-8111-111111111111',90)->'loyalty'->'kpis'->>'requested')::integer,2,'Both reward requests counted');
select is((public.business_metrics('d1200000-1111-4111-8111-111111111111',90)->'loyalty'->'kpis'->>'deliveries')::integer,1,'Only actual delivery counted');
select is((public.business_metrics('d1200000-1111-4111-8111-111111111111',90)->'loyalty'->'kpis'->>'pending_total')::integer,1,'One pending voucher remains');
select is(jsonb_array_length(public.business_metrics('d1200000-1111-4111-8111-111111111111',90)->'loyalty'->'heatmap'),56,'Complete local heatmap');
select is(jsonb_array_length(public.business_metrics('d1200000-1111-4111-8111-111111111111',90)->'loyalty'->'daily'),90,'Complete daily series');
reset role;

select is((select count(*) from public.achievement_manual_awards where business_id='d1200000-1111-4111-8111-111111111111'),1::bigint,'One immutable audited award');
select ok(not has_table_privilege('authenticated','public.achievement_manual_awards','SELECT,INSERT,UPDATE,DELETE'),'Manual awards closed to direct table access');
select ok(not has_function_privilege('anon','public.business_metrics(uuid,integer)','EXECUTE'),'Anonymous metrics denied');
select ok(not has_function_privilege('authenticated','private.achievement_purchase_times(uuid,uuid,text)','EXECUTE'),'Purchase projection is internal only');
select ok(not has_table_privilege('authenticated',format('public.%I',t),'SELECT,INSERT,UPDATE,DELETE'),'No direct economic permissions: '||t)
from unnest(array['point_transactions','achievement_point_claims','reward_redemptions','reward_redemption_uses','purchase_claim_tokens']) t;
select lives_ok($$update public.business_presentation set google_maps_url='https://maps.app.goo.gl/example' where business_id='d1200000-1111-4111-8111-111111111111'$$,'Valid Maps URL');
select throws_ok($$update public.business_presentation set google_maps_url='https://www.google.com/maps/../search' where business_id='d1200000-1111-4111-8111-111111111111'$$,'23514',null,'Maps path must stay within maps');
select throws_ok($$update public.business_presentation set google_maps_url='https://example.invalid/' where business_id='d1200000-1111-4111-8111-111111111111'$$,'23514',null,'Non-Maps origin denied');

-- Seasonal frames: enable explicitly in this isolated fixture. Existing merchant
-- selections are never silently changed by the migration.
update public.achievement_settings set active_ids = active_ids || array['event_new_year','event_christmas','event_neon_night']
where business_id='d1200000-1111-4111-8111-111111111111';
select set_config('test.empty_code',(select customer_code from public.profiles where id='d1100000-4444-4444-8444-444444444444'),true);
select set_config('request.jwt.claims','{"sub":"d1100000-2222-4222-8222-222222222222","role":"authenticated"}',true);
set local role authenticated;
select is((public.award_manual_achievement('d1200000-1111-4111-8111-111111111111',current_setting('test.customer_code'),id)->>'already_awarded')::boolean,false,'Staff confirms seasonal achievement '||id)
from unnest(array['event_new_year','event_christmas','event_neon_night']) id;
select is((public.award_manual_achievement('d1200000-1111-4111-8111-111111111111',current_setting('test.customer_code'),'event_new_year')->>'already_awarded')::boolean,true,'Seasonal approval is idempotent');
select throws_ok(format('select public.award_manual_achievement(%L,%L,%L)','d1200000-1111-4111-8111-111111111111',current_setting('test.staff_code'),'event_new_year'),'PT403','self_award_forbidden','Seasonal self approval denied');
select throws_ok(format('select public.award_manual_achievement(%L,%L,%L)','d1200000-1111-4111-8111-111111111111',current_setting('test.empty_code'),'event_christmas'),'PT403','purchase_required','Seasonal approval needs a confirmed purchase');
reset role;
select set_config('request.jwt.claims','{"sub":"d1100000-3333-4333-8333-333333333333","role":"authenticated"}',true);
set local role authenticated;
select ok(public.achievement_profile('d1200000-1111-4111-8111-111111111111')->'frame_unlocked' ? id,'Server unlocks seasonal frame '||id)
from unnest(array['event_new_year','event_christmas','event_neon_night']) id;
select is(public.equip_achievement('d1200000-1111-4111-8111-111111111111',id,id)->>'frame',id,'Seasonal frame is equippable '||id)
from unnest(array['event_new_year','event_christmas','event_neon_night']) id;
select throws_ok($$select public.claim_achievement_bonus('d1200000-1111-4111-8111-111111111111','event_new_year')$$,'PT400','bonus_disabled','Seasonal cosmetic has no bonus');
reset role;
select is((select count(*) from public.achievement_point_claims where business_id='d1200000-1111-4111-8111-111111111111' and achievement_id='event_new_year'),0::bigint,'No seasonal points claim');
select * from finish();
rollback;
