begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions,pg_catalog;
select no_plan();
-- LOCAL disposable DB only. All synthetic rows roll back.
insert into auth.users(id,email,email_confirmed_at) values
('f1111111-1111-4111-8111-111111111111','reward-a@example.invalid',now()),
('f2222222-2222-4222-8222-222222222222','reward-b@example.invalid',now()),
('f3333333-3333-4333-8333-333333333333','reward-staff@example.invalid',now());
insert into public.businesses(id,name,slug,timezone) values
('fc111111-1111-4111-8111-111111111111','Reward test A','reward-test-a','America/Argentina/Cordoba'),
('fd111111-1111-4111-8111-111111111111','Reward test B','reward-test-b','America/Argentina/Cordoba');
update public.business_entitlements set loyalty_enabled=true where business_id='fc111111-1111-4111-8111-111111111111';
insert into public.loyalty_settings(business_id,currency_per_point,points_enabled) values('fc111111-1111-4111-8111-111111111111',1000,true);
insert into public.reward_offers values('fc111111-1111-4111-8111-111111111111',40,1000,true);
insert into public.business_memberships(business_id,user_id,role) values
('fc111111-1111-4111-8111-111111111111','f3333333-3333-4333-8333-333333333333','staff'),
('fd111111-1111-4111-8111-111111111111','f3333333-3333-4333-8333-333333333333','staff');
insert into public.point_transactions(business_id,customer_id,customer_code,actor_id,actor_role,entry_type,paid_amount,currency_per_point,points_delta,request_id)
select 'fc111111-1111-4111-8111-111111111111',id,customer_code,'f3333333-3333-4333-8333-333333333333','staff','credit',40000,1000,40,gen_random_uuid()
from public.profiles where id='f1111111-1111-4111-8111-111111111111';
select set_config('request.jwt.claims','{"sub":"f1111111-1111-4111-8111-111111111111","role":"authenticated"}',true);
set local role authenticated;
select is(public.get_my_rewards('fc111111-1111-4111-8111-111111111111')->>'balance','40','Earned balance');
select set_config('test.reward_id',public.claim_reward('fc111111-1111-4111-8111-111111111111','f4444444-4444-4444-8444-444444444444')->>'id',true);
select is(public.claim_reward('fc111111-1111-4111-8111-111111111111','f4444444-4444-4444-8444-444444444444')->>'id',current_setting('test.reward_id'),'Same request recovers same voucher');
select is(public.get_my_rewards('fc111111-1111-4111-8111-111111111111')->>'balance','0','Points spent at issuance');
select is(public.get_my_loyalty('fc111111-1111-4111-8111-111111111111')->>'balance','0','Existing point screen agrees');
select throws_ok($$select public.claim_reward('fc111111-1111-4111-8111-111111111111','f5555555-5555-4555-8555-555555555555')$$,'PT409','insufficient_points','Insufficient funds do not issue');
select throws_ok(format('select public.lookup_reward_voucher(%L,%L)','fc111111-1111-4111-8111-111111111111',current_setting('test.reward_id')),'PT403','business_access_denied','Customer cannot validate coupons');
select throws_ok($select public.list_reward_vouchers('fc111111-1111-4111-8111-111111111111')$,'PT403','business_access_denied','Customer cannot read operator inbox');
select ok(not has_table_privilege('authenticated','public.reward_redemptions','INSERT,UPDATE,DELETE,SELECT'),'No direct coupon exposure or writes');
reset role;
select is((select count(*) from public.reward_redemptions where business_id='fc111111-1111-4111-8111-111111111111'),1::bigint,'Replay did not duplicate claim');
select set_config('request.jwt.claims','{"sub":"f2222222-2222-4222-8222-222222222222","role":"authenticated"}',true);
set local role authenticated;
select is(jsonb_array_length(public.get_my_rewards('fc111111-1111-4111-8111-111111111111')->'vouchers'),0,'Other customer cannot enumerate vouchers');
reset role;
select set_config('request.jwt.claims','{"sub":"f3333333-3333-4333-8333-333333333333","role":"authenticated"}',true);
set local role authenticated;
select throws_ok(format('select public.lookup_reward_voucher(%L,%L)','fd111111-1111-4111-8111-111111111111',current_setting('test.reward_id')),'PT404','voucher_not_found','Cross-commerce lookup denied');
select is(public.lookup_reward_voucher('fc111111-1111-4111-8111-111111111111',current_setting('test.reward_id')::uuid)->>'status','available','Operator can verify available coupon');
select is(jsonb_array_length(public.list_reward_vouchers('fc111111-1111-4111-8111-111111111111')->'vouchers'),1,'Operator inbox contains available coupon');
select is(jsonb_array_length(public.list_reward_vouchers('fd111111-1111-4111-8111-111111111111')->'vouchers'),0,'Inbox scoped to business');
select is(public.use_reward_voucher('fc111111-1111-4111-8111-111111111111',current_setting('test.reward_id')::uuid,'f6666666-6666-4666-8666-666666666666','"1500.50"','Test ticket 1')->>'applied_discount','1000','Server records discount once');
select is(public.use_reward_voucher('fc111111-1111-4111-8111-111111111111',current_setting('test.reward_id')::uuid,'f6666666-6666-4666-8666-666666666666','"1500.50"','Test ticket 1')->>'status','used','Same consumption request recovers receipt');
select throws_ok(format('select public.use_reward_voucher(%L,%L,%L,%L,%L)','fc111111-1111-4111-8111-111111111111',current_setting('test.reward_id'),'f7777777-7777-4777-8777-777777777777','"1500.50"','Test ticket 1'),'PT409','voucher_already_used','Another request cannot reuse voucher');
select is(jsonb_array_length(public.list_reward_vouchers('fc111111-1111-4111-8111-111111111111')->'vouchers'),0,'Used coupon removed from inbox');
reset role;
select is((select count(*) from public.reward_redemption_uses where business_id='fc111111-1111-4111-8111-111111111111'),1::bigint,'Only one use exists');
select set_config('request.jwt.claims','{"sub":"f1111111-1111-4111-8111-111111111111","role":"authenticated"}',true);
set local role authenticated;
select is(public.get_my_rewards('fc111111-1111-4111-8111-111111111111')->>'balance','0','Using voucher does not charge points again');
reset role;
delete from public.business_memberships where user_id='f3333333-3333-4333-8333-333333333333';
select set_config('request.jwt.claims','{"sub":"f3333333-3333-4333-8333-333333333333","role":"authenticated"}',true);
set local role authenticated;
select throws_ok(format('select public.lookup_reward_voucher(%L,%L)','fc111111-1111-4111-8111-111111111111',current_setting('test.reward_id')),'PT403','business_access_denied','Same JWT membership revocation takes effect');
reset role;
select throws_ok($select public.list_reward_vouchers('fc111111-1111-4111-8111-111111111111')$,'PT403','business_access_denied','Revoked operator cannot read inbox');
reset role;
select ok(not has_function_privilege('anon','public.list_reward_vouchers(uuid,timestamptz,uuid,integer)','EXECUTE'),'Anonymous cannot read inbox');
select ok(not has_function_privilege('anon','public.claim_reward(uuid,uuid)','EXECUTE'),'Anonymous cannot claim');
select ok(not has_function_privilege('authenticated','private.reward_balance(uuid,uuid)','EXECUTE'),'No arbitrary-customer balance helper');
select ok((select relrowsecurity from pg_class where oid=format('public.%I',t)::regclass),'Closed RLS: '||t) from unnest(array['reward_offers','reward_redemptions','reward_redemption_uses'])t;
select * from finish();
rollback;
