begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions, pg_catalog;
select no_plan();

insert into auth.users (id, email, email_confirmed_at) values
  ('17290000-0000-4000-8000-000000000001', 'onboarding-admin@example.test', now()),
  ('17290000-0000-4000-8000-000000000002', 'onboarding-owner@example.test', now());
insert into private.platform_admins(user_id) values ('17290000-0000-4000-8000-000000000001');

set local role authenticated;
set local request.jwt.claims = '{"sub":"17290000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}';
select throws_ok($$select public.platform_create_business('Demo onboarding','test-onboarding','onboarding-owner@example.test',true,'17290000-0000-4000-8000-000000000003')$$,
  'PT403', 'platform_access_required', 'Platform writes require AAL2');
set local request.jwt.claims = '{"sub":"17290000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}';
select lives_ok($$select public.platform_create_business('Demo onboarding','test-onboarding','onboarding-owner@example.test',true,'17290000-0000-4000-8000-000000000003')$$,
  'AAL2 platform administrator can create a draft');
select is(public.platform_create_business('Demo onboarding','test-onboarding','onboarding-owner@example.test',true,'17290000-0000-4000-8000-000000000003'),
  (select id from public.businesses where slug='test-onboarding'), 'Retry returns the same business');
select throws_ok($$select public.platform_publish_business((select id from public.businesses where slug='test-onboarding'))$$,
  'PT400', 'active_menu_required', 'Cannot publish an empty menu');
select ok(not has_column_privilege('authenticated','public.businesses','is_published','UPDATE'), 'Publication is not writable directly');

set local request.jwt.claims = '{}';
set local role anon;
select is((select count(*) from public.businesses where slug='test-onboarding'),0::bigint,'Draft is hidden from anonymous readers');
set local role authenticated;
set local request.jwt.claims = '{"sub":"17290000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}';
select is((select is_published from public.businesses where slug='test-onboarding'),false,'Owner can access the draft');
select throws_ok($$select public.platform_publish_business((select id from public.businesses where slug='test-onboarding'))$$,
  'PT403', 'platform_access_required', 'Owner cannot publish even with AAL2');
insert into public.menu_categories (business_id,name,slug)
  select id, 'Entradas', 'entradas' from public.businesses where slug='test-onboarding';
insert into public.menu_items (business_id,category_id,name,description,price_amount)
  select b.id,c.id,'Empanada','De carne',1000 from public.businesses b
  join public.menu_categories c on c.business_id=b.id where b.slug='test-onboarding' and c.slug='entradas';

set local request.jwt.claims = '{"sub":"17290000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}';
select lives_ok($$select public.platform_publish_business((select id from public.businesses where slug='test-onboarding'))$$,
  'Can publish a populated draft');
set local request.jwt.claims = '{}';
set local role anon;
select is((select count(*) from public.businesses where slug='test-onboarding'),1::bigint,'Published business is anonymously visible');
select is((select e.loyalty_enabled from public.business_entitlements e join public.businesses b on b.id=e.business_id
  where b.slug='test-onboarding'),true,'The selected plan activates on publication');

reset role;
select * from finish();
rollback;
