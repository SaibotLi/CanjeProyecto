begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions, pg_catalog;
select no_plan();

insert into auth.users (id, email, email_confirmed_at) values
  ('17300000-0000-4000-8000-000000000001', 'team-platform@example.test', now()),
  ('17300000-0000-4000-8000-000000000002', 'team-owner@example.test', now()),
  ('17300000-0000-4000-8000-000000000003', 'team-employee@example.test', now()),
  ('17300000-0000-4000-8000-000000000004', 'team-unconfirmed@example.test', null);
insert into private.platform_admins(user_id) values ('17300000-0000-4000-8000-000000000001');

set local role authenticated;
set local request.jwt.claims = '{"sub":"17300000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}';
select set_config('test.team_business', public.platform_create_business('Team test','test-team','team-owner@example.test',true,'17300000-0000-4000-8000-000000000005')::text, true);
select set_config('test.other_business', public.platform_create_business('Other team','test-other-team','team-platform@example.test',true,'17300000-0000-4000-8000-000000000006')::text, true);

set local request.jwt.claims = '{"sub":"17300000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}';
select throws_ok($$select * from public.list_business_staff(current_setting('test.other_business')::uuid)$$,
  'PT403', 'business_owner_required', 'Owner cannot list another team');
select throws_ok($$select public.platform_assign_owner(current_setting('test.team_business')::uuid,'team-employee@example.test')$$,
  'PT403', 'platform_access_required', 'Owner cannot transfer title');
select is(public.add_business_staff(current_setting('test.team_business')::uuid,'team-unconfirmed@example.test'), null::boolean, 'Unconfirmed account is rejected');
select is(public.add_business_staff(current_setting('test.team_business')::uuid,'team-employee@example.test'), true, 'Owner can assign employee');
select is(public.add_business_staff(current_setting('test.team_business')::uuid,'team-employee@example.test'), false, 'Adding existing employee is idempotent');
select is((select count(*) from public.list_business_staff(current_setting('test.team_business')::uuid)), 1::bigint, 'Only staff appear in team list');
select is(public.remove_business_staff(current_setting('test.team_business')::uuid,'17300000-0000-4000-8000-000000000002'), false, 'Staff removal cannot revoke an administrator');
select is(public.remove_business_staff(current_setting('test.team_business')::uuid,'17300000-0000-4000-8000-000000000003'), true, 'Owner can revoke staff');

set local request.jwt.claims = '{"sub":"17300000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}';
select is(public.platform_assign_owner(current_setting('test.team_business')::uuid,'team-employee@example.test'), true, 'Platform can transfer a draft');
select is(public.platform_assign_owner(current_setting('test.team_business')::uuid,'team-employee@example.test'), false, 'Transfer retry is idempotent');

set local request.jwt.claims = '{"sub":"17300000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}';
select throws_ok($$select * from public.list_business_staff(current_setting('test.team_business')::uuid)$$,
  'PT403', 'business_owner_required', 'Former owner loses team management with the same JWT');

reset role;
select is((select role from public.business_memberships where business_id=current_setting('test.team_business')::uuid and user_id='17300000-0000-4000-8000-000000000002'), 'admin', 'Former owner retains ordinary admin role');
select is((select count(*) from private.business_team_events where business_id=current_setting('test.team_business')::uuid), 3::bigint, 'Only successful changes are audited');
select * from finish();
rollback;
