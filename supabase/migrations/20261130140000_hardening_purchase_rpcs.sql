begin;

-- AUD-011: Drop obsolete 3-arg submit_purchase_request overload that always fails invalid_order_identity.
drop function if exists public.submit_purchase_request(uuid, uuid, jsonb);

-- AUD-008: Cap spam rows per customer/business/hour to 1 row instead of inserting unbounded 'spam' rows.
create or replace function private.submit_purchase_request_core(p_business uuid, p_request uuid, p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := private.reward_user();
  row_data public.purchase_requests;
  existing_spam public.purchase_requests;
  line jsonb;
  item record;
  qty integer;
  total_amount numeric := 0;
  divisor numeric;
  snapshot jsonb := '[]'::jsonb;
begin
  if p_request is null or jsonb_typeof(p_items) is distinct from 'array' then
    raise exception using errcode = 'PT400', message = 'invalid_order';
  end if;
  if jsonb_array_length(p_items) not between 1 and 50 then
    raise exception using errcode = 'PT400', message = 'invalid_order';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_business::text || ':' || caller::text, 0));

  select * into row_data
  from public.purchase_requests
  where business_id = p_business and customer_id = caller and request_id = p_request;
  if found then
    return to_jsonb(row_data);
  end if;

  select s.currency_per_point into divisor
  from public.loyalty_settings s
  join public.businesses b on b.id = s.business_id
  join public.business_entitlements e on e.business_id = b.id
  where b.id = p_business and b.is_active and e.loyalty_enabled and s.points_enabled;
  if not found then
    raise exception using errcode = 'PT403', message = 'loyalty_unavailable';
  end if;

  if (
    select count(*)
    from public.purchase_requests
    where business_id = p_business
      and customer_id = caller
      and created_at > now() - interval '1 hour'
      and status in ('pending', 'rejected', 'expired', 'spam')
  ) >= 2 then
    select * into existing_spam
    from public.purchase_requests
    where business_id = p_business
      and customer_id = caller
      and created_at > now() - interval '1 hour'
      and status = 'spam'
    order by created_at desc
    limit 1;
    if found then
      return to_jsonb(existing_spam);
    end if;

    insert into public.purchase_requests(business_id, customer_id, request_id, items, total, points, status)
    values (p_business, caller, p_request, '[]', 0, 0, 'spam')
    returning * into row_data;
    return to_jsonb(row_data);
  end if;

  for line in select value from jsonb_array_elements(p_items) loop
    if coalesce(line->>'quantity', '') !~ '^[1-9][0-9]?$' then
      raise exception using errcode = 'PT400', message = 'invalid_quantity';
    end if;
    qty := (line->>'quantity')::integer;

    select m.id, m.name, m.price_amount into item
    from public.menu_items m
    join public.menu_categories c on c.id = m.category_id and c.business_id = m.business_id
    where m.id = (line->>'item_id')::uuid
      and m.business_id = p_business
      and m.is_active
      and m.is_available
      and c.is_active;

    if not found or item.price_amount <= 0 or exists(
      select 1 from jsonb_array_elements(snapshot) x where x->>'item_id' = item.id::text
    ) then
      raise exception using errcode = 'PT400', message = 'invalid_product';
    end if;

    total_amount := total_amount + item.price_amount * qty;
    snapshot := snapshot || jsonb_build_array(
      jsonb_build_object('item_id', item.id, 'name', item.name, 'quantity', qty, 'price', item.price_amount)
    );
  end loop;

  insert into public.purchase_requests(business_id, customer_id, request_id, items, total, points, status)
  values (p_business, caller, p_request, snapshot, total_amount, floor(total_amount / divisor), 'pending')
  returning * into row_data;

  return to_jsonb(row_data);
end $$;

-- AUD-010: Make public wrappers SECURITY DEFINER and revoke direct EXECUTE on private.* from anon/authenticated.
create or replace function public.save_purchase_settings(business_id uuid, enabled boolean, require_table boolean, item_ids uuid[])
returns jsonb language sql security definer set search_path = '' as $$
  select private.save_purchase_settings(business_id, enabled, require_table, item_ids)
$$;

create or replace function public.submit_purchase_request(business_id uuid, request_id uuid, items jsonb, customer_name text, table_number integer)
returns jsonb language sql security definer set search_path = '' as $$
  select private.submit_purchase_request(business_id, request_id, items, customer_name, table_number)
$$;

create or replace function public.list_purchase_requests(business_id uuid, staff boolean)
returns jsonb language sql security definer set search_path = '' as $$
  select private.list_purchase_requests(business_id, staff)
$$;

create or replace function public.decide_purchase_request(business_id uuid, order_id uuid, accept boolean)
returns jsonb language sql security definer set search_path = '' as $$
  select private.decide_purchase_request(business_id, order_id, accept)
$$;

revoke all on function
  private.get_purchase_settings(uuid),
  private.save_purchase_settings(uuid, boolean, boolean, uuid[]),
  private.submit_purchase_request(uuid, uuid, jsonb, text, integer),
  private.submit_purchase_request_core(uuid, uuid, jsonb),
  private.list_purchase_requests(uuid, boolean),
  private.decide_purchase_request(uuid, uuid, boolean)
from public, anon, authenticated, service_role;

revoke all on function
  public.save_purchase_settings(uuid, boolean, boolean, uuid[]),
  public.submit_purchase_request(uuid, uuid, jsonb, text, integer),
  public.list_purchase_requests(uuid, boolean),
  public.decide_purchase_request(uuid, uuid, boolean)
from public, anon, authenticated, service_role;

grant execute on function
  public.save_purchase_settings(uuid, boolean, boolean, uuid[]),
  public.submit_purchase_request(uuid, uuid, jsonb, text, integer),
  public.list_purchase_requests(uuid, boolean),
  public.decide_purchase_request(uuid, uuid, boolean)
to authenticated;

notify pgrst, 'reload schema';

commit;
