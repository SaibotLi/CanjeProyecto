begin;

create or replace function public.get_purchase_settings(business_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.get_purchase_settings(business_id)
$$;

revoke all on function public.get_purchase_settings(uuid) from public, anon, authenticated, service_role;
grant execute on function public.get_purchase_settings(uuid) to anon, authenticated;

notify pgrst, 'reload schema';

commit;
