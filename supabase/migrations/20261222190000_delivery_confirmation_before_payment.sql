begin;

alter table private.delivery_orders
  add column delivery_confirmed_at timestamptz,
  add column delivery_confirmed_by uuid references auth.users(id) on delete set null,
  drop constraint delivery_orders_status_check,
  add constraint delivery_orders_status_check
    check (status in ('pending_confirmation','awaiting_payment','pending','preparing','on_the_way','delivered','declined','cancelled')),
  add constraint delivery_unconfirmed_payment_hidden
    check (status <> 'pending_confirmation' or (payment_link = '' and payment_reference is null));

-- Existing prepaid orders may already have been paid. Preserve their workflow.
update private.delivery_orders
set status = 'pending_confirmation'
where status = 'pending' and payment_method = 'on_delivery';

drop index private.delivery_one_open_order;
create unique index delivery_one_open_order on private.delivery_orders (business_id, customer_id)
  where status in ('pending_confirmation','awaiting_payment','pending','preparing','on_the_way');

create or replace function public.submit_delivery_order(p_business uuid, p_request uuid, p_name text, p_address text,
  p_phone text, p_method text, p_items jsonb, p_expected_total numeric)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  settings private.delivery_settings%rowtype;
  saved private.delivery_orders%rowtype;
  products jsonb;
  subtotal numeric;
begin
  if caller is null then raise exception using errcode = 'PT403', message = 'delivery_forbidden'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_business::text, 401));
  select * into saved from private.delivery_orders
    where business_id = p_business and customer_id = caller and request_id = p_request;
  if found then return to_jsonb(saved) - 'delivery_confirmed_by'; end if;
  select s.* into settings from private.delivery_settings s join public.businesses b on b.id = s.business_id
    where s.business_id = p_business and s.enabled and b.is_active and b.is_published for share of s, b;
  if not found then raise exception using errcode = 'PT409', message = 'delivery_disabled'; end if;
  if p_request is null or p_expected_total is null
    or p_name is null or char_length(trim(p_name)) not between 3 and 100
    or p_address is null or char_length(trim(p_address)) not between 5 and 240
    or p_phone is null or trim(p_phone) !~ '^[+0-9 ()-]{7,30}$'
    or p_method is null or not ((p_method = 'prepaid' and settings.payment_link <> '') or
      (p_method = 'on_delivery' and settings.pay_on_delivery))
    or jsonb_typeof(p_items) is distinct from 'object'
  then raise exception using errcode = 'PT400', message = 'delivery_invalid'; end if;
  if (select count(*) from jsonb_each(p_items)) not between 1 and 30 or exists (
    select 1 from jsonb_each_text(p_items) x where x.value is null or x.value !~ '^([1-9]|1[0-9]|20)$'
  ) then raise exception using errcode = 'PT400', message = 'delivery_invalid'; end if;
  if exists (select 1 from private.delivery_orders where business_id = p_business and customer_id = caller
      and status in ('pending_confirmation','awaiting_payment','pending','preparing','on_the_way'))
  then raise exception using errcode = 'PT409', message = 'delivery_already_open'; end if;
  if (select count(*) from private.delivery_orders where business_id = p_business and customer_id = caller
      and created_at > now() - interval '1 hour') >= 5
    or (select count(*) from private.delivery_orders where business_id = p_business
      and (status in ('pending_confirmation','pending','preparing','on_the_way') or
        (status = 'awaiting_payment' and created_at > now() - interval '1 hour'))) >= 80
  then raise exception using errcode = 'PT429', message = 'delivery_limit'; end if;

  select jsonb_agg(jsonb_build_object('item_id', m.id, 'name', m.name, 'quantity', x.value::integer, 'price', m.price_amount) order by m.id),
    sum(m.price_amount * x.value::integer) into products, subtotal
  from jsonb_each_text(p_items) x
  join public.menu_items m on m.id::text = x.key and m.business_id = p_business
  join public.menu_categories c on c.id = m.category_id and c.business_id = m.business_id
  where m.is_active and m.is_available and c.is_active and m.price_amount > 0;
  if products is null or jsonb_array_length(products) <> (select count(*) from jsonb_each(p_items))
    or subtotal + settings.fee <> p_expected_total
  then raise exception using errcode = 'PT409', message = 'delivery_catalog_changed'; end if;

  insert into private.delivery_orders (business_id, customer_id, request_id, customer_name, address, phone,
    items, fee, total, payment_method, payment_link, status)
  values (p_business, caller, p_request, trim(p_name), trim(p_address), trim(p_phone),
    products, settings.fee, subtotal + settings.fee, p_method,
    '', 'pending_confirmation')
  returning * into saved;
  return to_jsonb(saved) - 'delivery_confirmed_by';
end;
$$;

create or replace function public.list_delivery_orders(p_business uuid, p_staff boolean)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or (p_staff is true and not (
    private.is_business_admin(p_business) or private.is_business_staff(p_business)
  )) then raise exception using errcode = 'PT403', message = 'delivery_forbidden'; end if;
  return coalesce((select jsonb_agg(to_jsonb(o) - 'delivery_confirmed_by' order by o.created_at desc) from (
    select * from private.delivery_orders
    where business_id = p_business and (
      (p_staff is true and (status in ('pending_confirmation','pending','preparing','on_the_way')
        or (status = 'awaiting_payment' and delivery_confirmed_at is not null)))
      or (p_staff is false and customer_id = auth.uid()
        and (created_at > now() - interval '48 hours' or status in ('pending_confirmation','awaiting_payment','pending','preparing','on_the_way')))
    )
    order by (status = 'awaiting_payment' and p_staff is true), created_at desc limit 80
  ) o), '[]'::jsonb);
end;
$$;

create or replace function public.advance_delivery_order(p_business uuid, p_order uuid, p_action text, p_reference text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  saved private.delivery_orders%rowtype;
  caller uuid := auth.uid();
  reference text := upper(trim(p_reference));
  next_status text;
  confirmed_link text;
begin
  if caller is null then raise exception using errcode = 'PT403', message = 'delivery_forbidden'; end if;
  select * into saved from private.delivery_orders where id = p_order and business_id = p_business for update;
  if not found then raise exception using errcode = 'PT404', message = 'delivery_missing'; end if;
  if p_action in ('report_payment','cancel') then
    if saved.customer_id <> caller then raise exception using errcode = 'PT403', message = 'delivery_forbidden'; end if;
    if saved.status = 'awaiting_payment' and p_action = 'report_payment' and reference ~ '^[0-9]{6,30}$' then
      update private.delivery_orders set status = 'pending', payment_reference = reference, updated_at = now() where id = saved.id;
      return;
    elsif saved.status in ('pending_confirmation','awaiting_payment') and p_action = 'cancel' then next_status := 'cancelled';
    end if;
  else
    if not (private.is_business_admin(p_business) or private.is_business_staff(p_business)) or not exists (
      select 1 from public.businesses where id = p_business and is_active
    ) then raise exception using errcode = 'PT403', message = 'delivery_forbidden'; end if;
    if saved.status = 'pending_confirmation' and p_action = 'confirm_delivery' then
      if saved.payment_method = 'prepaid' then
        select payment_link into confirmed_link from private.delivery_settings where business_id = p_business;
        if coalesce(confirmed_link, '') = '' then
          raise exception using errcode = 'PT409', message = 'delivery_payment_unavailable';
        end if;
        next_status := 'awaiting_payment';
      else
        next_status := 'preparing';
        confirmed_link := '';
      end if;
      update private.delivery_orders
      set status = next_status, payment_link = confirmed_link,
        delivery_confirmed_at = now(), delivery_confirmed_by = caller, updated_at = now()
      where id = saved.id;
      return;
    end if;

    next_status := case
      when saved.status = 'pending' and p_action = 'accept' and
        (saved.payment_method = 'on_delivery' or (reference <> '' and reference = saved.payment_reference)) then 'preparing'
      when saved.status in ('pending_confirmation','pending') and p_action = 'decline' then 'declined'
      when saved.status = 'preparing' and p_action = 'dispatch' then 'on_the_way'
      when saved.status = 'on_the_way' and p_action = 'deliver' then 'delivered'
    end;
    if next_status = 'preparing' and saved.payment_method = 'prepaid' then
      update private.delivery_orders set payment_verified_at = now(), payment_verified_by = caller where id = saved.id;
    end if;
  end if;
  if next_status is null then raise exception using errcode = 'PT409', message = 'delivery_invalid_transition'; end if;
  update private.delivery_orders set status = next_status, updated_at = now() where id = saved.id;
exception when unique_violation then
  raise exception using errcode = 'PT409', message = 'delivery_payment_reused';
end;
$$;

notify pgrst, 'reload schema';
commit;
