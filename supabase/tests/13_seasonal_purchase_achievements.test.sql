-- Rollback-only fixtures; never run against production customer data.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public,extensions,pg_catalog;
select no_plan();
insert into auth.users(id,email,email_confirmed_at) values
('d1500000-1111-4111-8111-111111111111','seasonal-1111@example.invalid',now()),
('d1500000-2222-4222-8222-222222222222','seasonal-2222@example.invalid',now()),
('d1500000-3333-4333-8333-333333333333','seasonal-3333@example.invalid',now()),
('d1500000-4444-4444-8444-444444444444','seasonal-4444@example.invalid',now()),
('d1500000-5555-4555-8555-555555555555','seasonal-5555@example.invalid',now()),
('d1500000-6666-4666-8666-666666666666','seasonal-6666@example.invalid',now()),
('d1500000-7777-4777-8777-777777777777','seasonal-7777@example.invalid',now()),
('d1500000-8888-4888-8888-888888888888','seasonal-8888@example.invalid',now()),
('d1500000-9999-4999-8999-999999999999','seasonal-9999@example.invalid',now()),
('d1500000-aaaa-4aaa-8aaa-aaaaaaaaaaaa','seasonal-aaaa@example.invalid',now());
insert into public.businesses(id,name,slug,timezone) values ('d1600000-1111-4111-8111-111111111111','Seasonal QA','seasonal-qa','America/Argentina/Cordoba');
update public.business_entitlements set loyalty_enabled=true where business_id='d1600000-1111-4111-8111-111111111111';
insert into public.loyalty_settings(business_id,currency_per_point,points_enabled) values ('d1600000-1111-4111-8111-111111111111',100,true);
insert into public.business_memberships(business_id,user_id,role) values ('d1600000-1111-4111-8111-111111111111','d1500000-1111-4111-8111-111111111111','admin');
insert into public.achievement_settings(business_id,enabled,active_ids) values ('d1600000-1111-4111-8111-111111111111',true,array['event_christmas','event_new_year','event_neon_night']);
with dates(customer_id,stamp) as (values
('d1500000-2222-4222-8222-222222222222'::uuid,timestamp '2025-12-22 23:30:00'),
('d1500000-3333-4333-8333-333333333333'::uuid,timestamp '2025-12-23 00:05:00'),
('d1500000-4444-4444-8444-444444444444'::uuid,timestamp '2025-12-26 23:30:00'),
('d1500000-5555-4555-8555-555555555555'::uuid,timestamp '2025-12-27 00:05:00'),
('d1500000-6666-4666-8666-666666666666'::uuid,timestamp '2025-12-29 23:30:00'),
('d1500000-7777-4777-8777-777777777777'::uuid,timestamp '2025-12-30 00:05:00'),
('d1500000-8888-4888-8888-888888888888'::uuid,timestamp '2026-01-02 23:30:00'),
('d1500000-9999-4999-8999-999999999999'::uuid,timestamp '2026-01-03 00:05:00'),
('d1500000-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,timestamp '2025-12-25 18:00:00'))
insert into public.point_transactions(business_id,customer_id,customer_code,actor_id,actor_role,entry_type,paid_amount,currency_per_point,points_delta,request_id,created_at)
select 'd1600000-1111-4111-8111-111111111111',p.id,p.customer_code,'d1500000-1111-4111-8111-111111111111','admin','credit',1000,100,10,gen_random_uuid(),dates.stamp at time zone 'America/Argentina/Cordoba' from dates join public.profiles p on p.id=dates.customer_id;
insert into public.point_transactions(business_id,customer_id,customer_code,actor_id,actor_role,entry_type,paid_amount,currency_per_point,points_delta,request_id,reverses_id,reason)
select business_id,customer_id,customer_code,'d1500000-1111-4111-8111-111111111111','admin','reversal',paid_amount,currency_per_point,-points_delta,gen_random_uuid(),id,'Seasonal QA reversal' from public.point_transactions where business_id='d1600000-1111-4111-8111-111111111111' and customer_id='d1500000-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
select set_config('request.jwt.claims','{"sub":"d1500000-2222-4222-8222-222222222222","role":"authenticated"}',true);
set local role authenticated;
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'real_unlocked') ? 'event_christmas',false,'Christmas local 2025-12-22 23:30:00');
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'real_unlocked') ? 'event_new_year',false,'New Year local 2025-12-22 23:30:00');
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'real_unlocked') ? 'event_neon_night',false,'Neon never unlocks from calendar purchases');
reset role;
select set_config('request.jwt.claims','{"sub":"d1500000-3333-4333-8333-333333333333","role":"authenticated"}',true);
set local role authenticated;
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'real_unlocked') ? 'event_christmas',true,'Christmas local 2025-12-23 00:05:00');
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'real_unlocked') ? 'event_new_year',false,'New Year local 2025-12-23 00:05:00');
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'real_unlocked') ? 'event_neon_night',false,'Neon never unlocks from calendar purchases');
reset role;
select set_config('request.jwt.claims','{"sub":"d1500000-4444-4444-8444-444444444444","role":"authenticated"}',true);
set local role authenticated;
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'real_unlocked') ? 'event_christmas',true,'Christmas local 2025-12-26 23:30:00');
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'real_unlocked') ? 'event_new_year',false,'New Year local 2025-12-26 23:30:00');
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'real_unlocked') ? 'event_neon_night',false,'Neon never unlocks from calendar purchases');
reset role;
select set_config('request.jwt.claims','{"sub":"d1500000-5555-4555-8555-555555555555","role":"authenticated"}',true);
set local role authenticated;
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'real_unlocked') ? 'event_christmas',false,'Christmas local 2025-12-27 00:05:00');
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'real_unlocked') ? 'event_new_year',false,'New Year local 2025-12-27 00:05:00');
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'real_unlocked') ? 'event_neon_night',false,'Neon never unlocks from calendar purchases');
reset role;
select set_config('request.jwt.claims','{"sub":"d1500000-6666-4666-8666-666666666666","role":"authenticated"}',true);
set local role authenticated;
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'real_unlocked') ? 'event_christmas',false,'Christmas local 2025-12-29 23:30:00');
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'real_unlocked') ? 'event_new_year',false,'New Year local 2025-12-29 23:30:00');
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'real_unlocked') ? 'event_neon_night',false,'Neon never unlocks from calendar purchases');
reset role;
select set_config('request.jwt.claims','{"sub":"d1500000-7777-4777-8777-777777777777","role":"authenticated"}',true);
set local role authenticated;
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'real_unlocked') ? 'event_christmas',false,'Christmas local 2025-12-30 00:05:00');
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'real_unlocked') ? 'event_new_year',true,'New Year local 2025-12-30 00:05:00');
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'real_unlocked') ? 'event_neon_night',false,'Neon never unlocks from calendar purchases');
reset role;
select set_config('request.jwt.claims','{"sub":"d1500000-8888-4888-8888-888888888888","role":"authenticated"}',true);
set local role authenticated;
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'real_unlocked') ? 'event_christmas',false,'Christmas local 2026-01-02 23:30:00');
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'real_unlocked') ? 'event_new_year',true,'New Year local 2026-01-02 23:30:00');
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'real_unlocked') ? 'event_neon_night',false,'Neon never unlocks from calendar purchases');
reset role;
select set_config('request.jwt.claims','{"sub":"d1500000-9999-4999-8999-999999999999","role":"authenticated"}',true);
set local role authenticated;
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'real_unlocked') ? 'event_christmas',false,'Christmas local 2026-01-03 00:05:00');
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'real_unlocked') ? 'event_new_year',false,'New Year local 2026-01-03 00:05:00');
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'real_unlocked') ? 'event_neon_night',false,'Neon never unlocks from calendar purchases');
reset role;
select set_config('request.jwt.claims','{"sub":"d1500000-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}',true);
set local role authenticated;
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'real_unlocked') ? 'event_christmas',false,'Christmas local 2025-12-25 18:00:00 reversed');
select is(public.achievement_profile('d1600000-1111-4111-8111-111111111111')->>'balance','0','Reversed purchase leaves zero balance');
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'real_unlocked') ? 'event_new_year',false,'New Year local 2025-12-25 18:00:00');
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'real_unlocked') ? 'event_neon_night',false,'Neon never unlocks from calendar purchases');
reset role;
-- Manual route remains available outside the calendar window.
select set_config('test.seasonal_customer_code',(select customer_code from public.profiles where id='d1500000-2222-4222-8222-222222222222'),true);
select set_config('request.jwt.claims','{"sub":"d1500000-1111-4111-8111-111111111111","role":"authenticated"}',true);
set local role authenticated;
select lives_ok(format('select public.award_manual_achievement(%L,%L,%L)','d1600000-1111-4111-8111-111111111111',current_setting('test.seasonal_customer_code'),'event_christmas'),'Manual Christmas approval outside dates');
reset role;
select set_config('request.jwt.claims','{"sub":"d1500000-2222-4222-8222-222222222222","role":"authenticated"}',true);
set local role authenticated;
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'frame_unlocked') ? 'event_christmas',true,'Manual award unlocks Christmas frame');
select is(public.equip_achievement('d1600000-1111-4111-8111-111111111111','event_christmas','event_christmas')->>'frame','event_christmas','Unlocked frame can be equipped');
select is(public.achievement_profile('d1600000-1111-4111-8111-111111111111')->>'balance','10','Own purchase balance before seasonal claim');
select throws_ok($$select public.claim_achievement_bonus('d1600000-1111-4111-8111-111111111111','event_christmas')$$,'PT400','bonus_disabled','Christmas is cosmetic only');
select is(public.achievement_profile('d1600000-1111-4111-8111-111111111111')->>'balance','10','Cosmetic unlock does not change balance');
reset role;
update public.achievement_settings set active_ids=array['event_new_year','event_neon_night'] where business_id='d1600000-1111-4111-8111-111111111111';
select set_config('request.jwt.claims','{"sub":"d1500000-3333-4333-8333-333333333333","role":"authenticated"}',true);
set local role authenticated;
select is((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'real_unlocked') ? 'event_christmas',false,'Disabled seasonal reward stays locked despite qualifying date');
reset role;
-- Expanded catalogue: calendar dates unlock cosmetic-only events without minting points.
update public.achievement_settings set active_ids=array['event_sakura','event_halloween','event_rubi','founder_vip'] where business_id='d1600000-1111-4111-8111-111111111111';
insert into public.point_transactions(business_id,customer_id,customer_code,actor_id,actor_role,entry_type,paid_amount,currency_per_point,points_delta,request_id,created_at)
select 'd1600000-1111-4111-8111-111111111111',p.id,p.customer_code,'d1500000-1111-4111-8111-111111111111','admin','credit',1000,100,10,gen_random_uuid(),d.stamp at time zone 'America/Argentina/Cordoba'
from public.profiles p cross join (values (timestamp '2025-09-20 12:00:00'),(timestamp '2025-10-31 12:00:00'),(timestamp '2025-07-20 12:00:00')) d(stamp)
where p.id='d1500000-3333-4333-8333-333333333333';
select set_config('request.jwt.claims','{"sub":"d1500000-3333-4333-8333-333333333333","role":"authenticated"}',true);
set local role authenticated;
select ok((public.achievement_profile('d1600000-1111-4111-8111-111111111111')->'frame_unlocked') ?& array['event_sakura','event_halloween','event_rubi'],'New seasonal celebrations unlock from actual confirmed local dates');
select is(public.equip_achievement('d1600000-1111-4111-8111-111111111111','event_sakura','event_sakura')->>'frame','event_sakura','Sakura can be equipped');
select throws_ok($$select public.claim_achievement_bonus('d1600000-1111-4111-8111-111111111111','event_sakura')$$,'PT400','bonus_disabled','New cosmetic-only reward cannot create points');
reset role;
select * from finish();
rollback;
