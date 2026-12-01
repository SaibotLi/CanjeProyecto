begin;

-- 1. Trazabilidad obligatoria: registrar qué operador aprobó o rechazó cada solicitud.
alter table public.purchase_requests
  add column if not exists decided_by uuid references public.profiles(id);

create or replace function private.decide_purchase_request(p_business uuid, p_id uuid, p_accept boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := private.reward_user();
  r public.purchase_requests;
  code text;
  credited jsonb;
begin
  perform private.loyalty_operator(p_business, false, true);
  select * into r from public.purchase_requests where business_id = p_business and id = p_id for update;
  if not found or (p_accept and r.customer_id = caller) then
    raise exception using errcode = 'PT403', message = 'invalid_order';
  end if;
  if r.status <> 'pending' then
    return to_jsonb(r);
  end if;
  if r.created_at <= now() - interval '1 hour' then
    update public.purchase_requests set status = 'expired' where id = r.id returning * into r;
    return to_jsonb(r);
  end if;
  if p_accept then
    select customer_code into code from public.profiles where id = r.customer_id;
    credited := private.credit_points(p_business, code, to_jsonb(r.total::text), r.id, 'Solicitud de compra');
  end if;
  update public.purchase_requests
  set status = case when p_accept then 'approved' else 'rejected' end,
      points = case when p_accept then (credited->>'points_delta')::bigint else points end,
      decided_at = now(),
      decided_by = caller
  where id = r.id
  returning * into r;
  return to_jsonb(r);
end $$;

create or replace function private.list_purchase_requests(p_business uuid, p_staff boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := private.reward_user();
  result jsonb;
  count_pending bigint := 0;
  count_rewards bigint := 0;
begin
  if p_staff then
    perform private.loyalty_operator(p_business, false, true);
  end if;
  update public.purchase_requests
  set status = 'expired'
  where business_id = p_business
    and status = 'pending'
    and created_at <= now() - interval '1 hour'
    and (p_staff or customer_id = caller);

  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc), '[]') into result
  from (
    select r.*, p.display_name, dec.display_name as decided_by_name
    from public.purchase_requests r
    join public.profiles p on p.id = r.customer_id
    left join public.profiles dec on dec.id = r.decided_by
    where r.business_id = p_business
      and (p_staff or r.customer_id = caller)
    order by case when r.status = 'pending' then 0 when r.status = 'spam' then 2 else 1 end, r.created_at desc
    limit 100
  ) q;

  if p_staff then
    select count(*) into count_pending from public.purchase_requests where business_id = p_business and status = 'pending';
    select count(*) into count_rewards from public.reward_redemptions r
    where r.business_id = p_business
      and not exists(select 1 from public.reward_redemption_uses u where u.business_id = r.business_id and u.redemption_id = r.id);
  end if;

  return jsonb_build_object('rows', result, 'pending', count_pending, 'rewards', count_rewards);
end $$;

-- 2. Máximo 1 solicitud pending activa por cliente/comercio + Circuit Breaker global por comercio (35 pending/h).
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

  update public.purchase_requests
  set status = 'expired'
  where business_id = p_business
    and customer_id = caller
    and status = 'pending'
    and created_at <= now() - interval '1 hour';

  if exists(
    select 1 from public.purchase_requests
    where business_id = p_business
      and customer_id = caller
      and status = 'pending'
      and created_at > now() - interval '1 hour'
  ) then
    raise exception using errcode = 'PT429', message = 'pending_order_exists';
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

  if (
    select count(*)
    from public.purchase_requests
    where business_id = p_business
      and status = 'pending'
      and created_at > now() - interval '1 hour'
  ) >= 35 then
    raise exception using errcode = 'PT429', message = 'business_inbox_full';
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

-- 3. Paridad de parámetros en idempotencia (PT409 idempotency_conflict).
create or replace function private.submit_purchase_request(p_business uuid, p_request uuid, p_items jsonb, p_name text, p_table integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := private.reward_user();
  cfg public.purchase_settings;
  result jsonb;
  existing public.purchase_requests;
  norm_existing jsonb;
  norm_incoming jsonb;
begin
  if exists(
    select 1 from public.business_memberships m
    where m.business_id = p_business and m.user_id = caller and m.role in ('admin', 'staff')
  ) then
    raise exception using errcode = 'PT403', message = 'staff_cannot_order';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_business::text || ':' || caller::text, 0));

  select * into cfg from public.purchase_settings where business_id = p_business for share;
  if not found or not cfg.enabled then
    raise exception using errcode = 'PT403', message = 'orders_disabled';
  end if;

  if p_name is null or char_length(btrim(p_name)) not between 2 and 80
     or (cfg.require_table and (p_table is null or p_table not between 1 and 9999)) then
    raise exception using errcode = 'PT400', message = 'invalid_order_identity';
  end if;

  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception using errcode = 'PT400', message = 'invalid_order';
  end if;

  select * into existing
  from public.purchase_requests
  where business_id = p_business and customer_id = caller and request_id = p_request;

  if found then
    if existing.status <> 'spam' then
      select coalesce(jsonb_agg(jsonb_build_object('item_id', x->>'item_id', 'quantity', (x->>'quantity')::integer) order by x->>'item_id'), '[]'::jsonb)
        into norm_existing from jsonb_array_elements(existing.items) x;
      select coalesce(jsonb_agg(jsonb_build_object('item_id', x->>'item_id', 'quantity', (x->>'quantity')::integer) order by x->>'item_id'), '[]'::jsonb)
        into norm_incoming from jsonb_array_elements(p_items) x;

      if coalesce(existing.customer_name, '') is distinct from btrim(p_name)
         or existing.table_number is distinct from (case when cfg.require_table then p_table else null end)
         or norm_existing is distinct from norm_incoming then
        raise exception using errcode = 'PT409', message = 'idempotency_conflict';
      end if;
    end if;
    return to_jsonb(existing);
  end if;

  if exists(
    select 1 from jsonb_array_elements(p_items) x
    where not coalesce((x->>'item_id')::uuid = any(cfg.item_ids), false)
  ) then
    raise exception using errcode = 'PT400', message = 'product_not_orderable';
  end if;

  result := private.submit_purchase_request_core(p_business, p_request, p_items);
  update public.purchase_requests
  set customer_name = btrim(p_name),
      table_number = case when cfg.require_table then p_table else null end
  where id = (result->>'id')::uuid
  returning to_jsonb(purchase_requests) into result;

  return result;
end $$;

revoke all on function
  private.decide_purchase_request(uuid, uuid, boolean),
  private.list_purchase_requests(uuid, boolean),
  private.submit_purchase_request_core(uuid, uuid, jsonb),
  private.submit_purchase_request(uuid, uuid, jsonb, text, integer)
from public, anon, authenticated, service_role;

notify pgrst, 'reload schema';

commit;
