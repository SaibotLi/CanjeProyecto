begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions,pg_catalog;
select no_plan();
-- Synthetic, transactional test-only identities. Never run against production.
insert into auth.users(id,email,email_confirmed_at) values
('e1111111-1111-4111-8111-111111111111','achievement-a@example.invalid',now()),
('e2222222-2222-4222-8222-222222222222','achievement-b@example.invalid',now()),
('e3333333-3333-4333-8333-333333333333','achievement-admin@example.invalid',now());
insert into public.businesses(id,name,slug,timezone) values
('ea111111-1111-4111-8111-111111111111','Achievement test A','achievement-test-a','America/Argentina/Cordoba'),
('eb111111-1111-4111-8111-111111111111','Achievement test B','achievement-test-b','America/Argentina/Cordoba');
update public.business_entitlements set loyalty_enabled=true where business_id='ea111111-1111-4111-8111-111111111111';
insert into public.business_memberships(business_id,user_id,role) values('ea111111-1111-4111-8111-111111111111','e3333333-3333-4333-8333-333333333333','admin');
select set_config('request.jwt.claims','{"sub":"e1111111-1111-4111-8111-111111111111","role":"authenticated"}',true);
set local role authenticated;
select is((public.achievement_profile('ea111111-1111-4111-8111-111111111111')->>'enabled')::boolean,false,'Absent settings opt out');
select throws_ok($$select public.equip_achievement('ea111111-1111-4111-8111-111111111111','quiet','quiet')$$,'PT403','reward_locked','Cannot self-award');
select throws_ok($$select public.save_achievement_settings('ea111111-1111-4111-8111-111111111111','{}')$$,'PT403','business_admin_required','Customer cannot configure');
select ok(not has_table_privilege('authenticated','public.achievement_equipment','INSERT'),'No direct equipment grants');
select ok(not has_table_privilege('authenticated','public.achievement_settings','UPDATE'),'No direct configuration grants');
reset role;
select set_config('request.jwt.claims','{"sub":"e3333333-3333-4333-8333-333333333333","role":"authenticated"}',true);
set local role authenticated;
select is((public.achievement_profile('ea111111-1111-4111-8111-111111111111')->>'admin_preview')::boolean,true,'Current commerce admin has preview');
select is(public.equip_achievement('ea111111-1111-4111-8111-111111111111','first','regular')->>'frame','regular','Admin may try rank cosmetics while system is off');
select is((public.achievement_profile('ea111111-1111-4111-8111-111111111111')->>'visits')::integer,0,'Preview creates no visits');
select lives_ok($$select public.save_achievement_settings('ea111111-1111-4111-8111-111111111111','{"enabled":true,"first_goal":1,"regular_goal":3,"quiet_goal":3,"quiet_days":[1,2,3,4],"quiet_start":17,"quiet_end":20}')$$,'Own admin can configure');
select throws_ok($$select public.save_achievement_settings('eb111111-1111-4111-8111-111111111111','{}')$$,'PT403','business_admin_required','No cross-tenant configuration');
reset role;
-- Monday/Tuesday/Wednesday 18:00 local; Monday duplicate must not count twice.
insert into public.point_transactions(business_id,customer_id,customer_code,actor_id,actor_role,entry_type,paid_amount,currency_per_point,points_delta,request_id,created_at)
select 'ea111111-1111-4111-8111-111111111111',p.id,p.customer_code,'e3333333-3333-4333-8333-333333333333','admin','credit',1000,1000,1,gen_random_uuid(),d
from public.profiles p cross join unnest(array['2026-11-23 21:00+00'::timestamptz,'2026-11-23 21:30+00'::timestamptz,'2026-11-24 21:00+00'::timestamptz,'2026-11-25 21:00+00'::timestamptz]) d
where p.id='e1111111-1111-4111-8111-111111111111';
select set_config('request.jwt.claims','{"sub":"e1111111-1111-4111-8111-111111111111","role":"authenticated"}',true);
set local role authenticated;
select is((public.achievement_profile('ea111111-1111-4111-8111-111111111111')->>'visits')::integer,3,'One count per local date');
select is((public.achievement_profile('ea111111-1111-4111-8111-111111111111')->>'quiet_visits')::integer,3,'Local quiet interval');
select is(public.equip_achievement('ea111111-1111-4111-8111-111111111111','regular','regular')->>'frame','regular','Unlocked frame is persisted');
select is(public.achievement_profile('ea111111-1111-4111-8111-111111111111')->>'title','regular','Title persists independently');
reset role;
select set_config('request.jwt.claims','{"sub":"e2222222-2222-4222-8222-222222222222","role":"authenticated"}',true);
set local role authenticated;
select is((public.achievement_profile('ea111111-1111-4111-8111-111111111111')->>'visits')::integer,0,'Other user has no inherited progress');
select is((select count(*) from public.achievement_equipment),0::bigint,'RLS hides other users equipment');
reset role;
-- Reverse the sole Wednesday credit; both progress and equipped rewards must downgrade.
insert into public.point_transactions(business_id,customer_id,customer_code,actor_id,actor_role,entry_type,paid_amount,currency_per_point,points_delta,request_id,reverses_id,reason,reference)
select business_id,customer_id,customer_code,actor_id,'admin','reversal',paid_amount,currency_per_point,-points_delta,gen_random_uuid(),id,'Test reversal',reference
from public.point_transactions where business_id='ea111111-1111-4111-8111-111111111111' and created_at='2026-11-25 21:00+00';
select set_config('request.jwt.claims','{"sub":"e1111111-1111-4111-8111-111111111111","role":"authenticated"}',true);
set local role authenticated;
select is((public.achievement_profile('ea111111-1111-4111-8111-111111111111')->>'visits')::integer,2,'Reversed purchases excluded');
select is(public.achievement_profile('ea111111-1111-4111-8111-111111111111')->>'frame',null,'Invalid equipped frame not exposed');
reset role;
select set_config('request.jwt.claims','{}',true);
set local role anon;
select ok(not has_function_privilege('anon','public.achievement_profile(uuid)','EXECUTE'),'Anonymous cannot read private aggregates');
reset role;
-- Revoking membership immediately removes cosmetic test eligibility.
delete from public.business_memberships where business_id='ea111111-1111-4111-8111-111111111111' and user_id='e3333333-3333-4333-8333-333333333333';
select set_config('request.jwt.claims','{"sub":"e3333333-3333-4333-8333-333333333333","role":"authenticated"}',true);
set local role authenticated;
select is((public.achievement_profile('ea111111-1111-4111-8111-111111111111')->>'admin_preview')::boolean,false,'Revoked admin loses preview');
select is(public.achievement_profile('ea111111-1111-4111-8111-111111111111')->>'frame',null,'Revoked admin cannot retain unearned frame');
reset role;
select * from finish();
rollback;
