begin;

-- Covers the customer history query without scanning the whole tenant inbox.
create index if not exists delivery_orders_customer_history_idx
  on private.delivery_orders (business_id, customer_id, created_at desc);

-- Resolve only the already-authorized podium references, in one statement.
create or replace function public.ranking_avatar_paths(avatar_ids uuid[])
returns table (avatar_id uuid, object_path text)
language sql stable security definer set search_path = '' as $$
  select o.id, o.name
  from storage.objects o
  join public.profiles p on o.name = p.id::text || '/avatar.webp'
  where cardinality(avatar_ids) between 1 and 3
    and o.id = any(avatar_ids) and o.bucket_id = 'user-avatars'
    and p.ranking_avatar_visible and not p.ranking_hidden
$$;
revoke all on function public.ranking_avatar_paths(uuid[]) from public, anon, authenticated, service_role;
grant execute on function public.ranking_avatar_paths(uuid[]) to service_role;
notify pgrst, 'reload schema';
commit;
