begin;
alter table public.point_transactions drop constraint point_transactions_shape_check;
alter table public.point_transactions add constraint point_transactions_shape_check check (
    (entry_type = 'credit' and reverses_id is null and reason is null
      and actor_id <> customer_id and points_delta = pg_catalog.floor(paid_amount / currency_per_point))
    or (entry_type = 'reversal' and reverses_id is not null and reverses_id <> id
      and reason is not null and points_delta = -pg_catalog.floor(paid_amount / currency_per_point)));

create or replace function private.reverse_credit(business_id uuid, original_id uuid, reason text, request_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare actor uuid := auth.uid(); active boolean; why text := pg_catalog.btrim(reason);
  member_role text; original public.point_transactions; existing public.point_transactions; result public.point_transactions;
begin
  member_role := private.loyalty_operator(business_id,false,true);
  select b.is_active into active from public.businesses b where b.id=business_id for share;
  if request_id is null or why is null or char_length(why) not between 1 and 240 then
    raise exception using errcode = 'PT400', message = 'invalid_request_or_reason';
  end if;
  select t.* into existing from public.point_transactions t where t.business_id=reverse_credit.business_id and t.request_id=reverse_credit.request_id;
  if found then
    if existing.entry_type <> 'reversal' or existing.actor_id <> actor or existing.reverses_id is distinct from original_id or existing.reason <> why then
      raise exception using errcode = 'PT409', message = 'idempotency_conflict';
    end if;
    return private.loyalty_receipt(existing);
  end if;
  perform private.require_loyalty_entitlement(business_id,true);
  if active is distinct from true then raise exception using errcode = 'PT403', message = 'business_inactive'; end if;
  select t.* into original from public.point_transactions t where t.business_id=reverse_credit.business_id and t.id=original_id for update;
  if not found or original.entry_type <> 'credit' then raise exception using errcode = 'PT404', message = 'credit_unavailable'; end if;
  -- Recheck after waiting for an original-row lock: a concurrent same-request
  -- reversal must recover the winner, rather than report already reversed.
  select t.* into existing from public.point_transactions t where t.business_id=reverse_credit.business_id and t.request_id=reverse_credit.request_id;
  if found then
    if existing.entry_type <> 'reversal' or existing.actor_id <> actor or existing.reverses_id is distinct from original_id or existing.reason <> why then
      raise exception using errcode = 'PT409', message = 'idempotency_conflict';
    end if;
    return private.loyalty_receipt(existing);
  end if;
  if exists (select 1 from public.point_transactions t where t.reverses_id=original_id) then
    raise exception using errcode = 'PT409', message = 'credit_already_reversed';
  end if;
  perform 1 from public.profiles where id = original.customer_id for update;
  if member_role = 'staff' and (original.actor_id <> actor or clock_timestamp() >= original.created_at + interval '30 minutes') then
    raise exception using errcode = 'PT403', message = 'staff_reversal_window';
  end if;
  if member_role = 'staff' and private.reward_balance(business_id, original.customer_id) < original.points_delta then
    raise exception using errcode = 'PT409', message = 'reversal_insufficient_balance';
  end if;
  insert into public.point_transactions (business_id,customer_id,customer_code,actor_id,actor_role,entry_type,
    paid_amount,currency_per_point,points_delta,request_id,reference,reverses_id,reason)
    values (business_id,original.customer_id,original.customer_code,actor,member_role,'reversal',original.paid_amount,
      original.currency_per_point,-original.points_delta,request_id,original.reference,original_id,why)
    on conflict on constraint point_transactions_request_key do nothing returning * into result;
  if found then return private.loyalty_receipt(result); end if;
  select t.* into existing from public.point_transactions t where t.business_id=reverse_credit.business_id and t.request_id=reverse_credit.request_id;
  if not found or existing.entry_type <> 'reversal' or existing.actor_id <> actor or existing.reverses_id is distinct from original_id or existing.reason <> why then
    raise exception using errcode = 'PT409', message = 'idempotency_conflict';
  end if;
  return private.loyalty_receipt(existing);
end;
$$;


create function public.preview_credit_reversal(p_business uuid, p_credit uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare original public.point_transactions; member_role text; balance numeric;
begin
  member_role := private.loyalty_operator(p_business,false,false);
  select * into original from public.point_transactions
    where business_id=p_business and id=p_credit and entry_type='credit';
  if not found then raise exception using errcode='PT404', message='credit_unavailable'; end if;
  if member_role='staff' and (original.actor_id<>auth.uid() or now() >= original.created_at + interval '30 minutes') then
    raise exception using errcode='PT403', message='staff_reversal_window';
  end if;
  balance := private.reward_balance(p_business,original.customer_id);
  return jsonb_build_object('balance_after',(balance-original.points_delta)::text);
end;
$$;

alter table public.business_presentation add column product_layout text not null default 'vertical'
  check (product_layout in ('horizontal','vertical'));
grant update (product_layout) on public.business_presentation to authenticated;

create function public.set_product_layout(p_business uuid, p_layout text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare saved text;
begin
  perform private.loyalty_operator(p_business,false,true);
  if p_layout is null or p_layout not in ('horizontal','vertical') then
    raise exception using errcode='PT400', message='invalid_product_layout';
  end if;
  perform 1 from public.businesses where id=p_business and is_active for share;
  if not found then raise exception using errcode='PT403', message='business_inactive'; end if;
  update public.business_presentation set product_layout=p_layout where business_id=p_business returning product_layout into saved;
  return saved;
end;
$$;

revoke all on function public.preview_credit_reversal(uuid,uuid), public.set_product_layout(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.preview_credit_reversal(uuid,uuid), public.set_product_layout(uuid,text) to authenticated;
notify pgrst, 'reload schema';
commit;
