begin;

create table public.reward_offers (
 business_id uuid primary key references public.businesses(id) on update restrict on delete restrict,
 points_cost bigint not null check(points_cost between 1 and 1000000),
 discount_amount numeric not null check(discount_amount>0 and discount_amount<=1000000 and scale(discount_amount)<=2),
 is_active boolean not null default false
);
create table public.reward_redemptions (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.businesses(id) on update restrict on delete restrict,
 customer_id uuid not null references public.profiles(id) on update restrict on delete restrict,
 request_id uuid not null,
 points_cost bigint not null check(points_cost>0),
 discount_amount numeric not null check(discount_amount>0 and discount_amount<=1000000 and scale(discount_amount)<=2),
 created_at timestamptz not null default clock_timestamp(),
 unique(business_id,id), unique(business_id,customer_id,request_id)
);
create index reward_redemptions_customer_idx on public.reward_redemptions(business_id,customer_id,created_at desc,id desc);
create table public.reward_redemption_uses (
 redemption_id uuid primary key,
 business_id uuid not null,
 actor_id uuid not null references public.profiles(id) on update restrict on delete restrict,
 request_id uuid not null,
 purchase_total numeric not null check(purchase_total>0 and scale(purchase_total)<=2),
 applied_discount numeric not null check(applied_discount>0 and applied_discount<=purchase_total and scale(applied_discount)<=2),
 reference text not null check(char_length(reference) between 1 and 120 and btrim(reference)=reference),
 created_at timestamptz not null default clock_timestamp(),
 foreign key(business_id,redemption_id) references public.reward_redemptions(business_id,id) on update restrict on delete restrict,
 unique(business_id,request_id)
);
alter table public.reward_offers enable row level security;
alter table public.reward_redemptions enable row level security;
alter table public.reward_redemption_uses enable row level security;
revoke all on public.reward_offers,public.reward_redemptions,public.reward_redemption_uses from public,anon,authenticated,service_role;
-- This is the only initial live offer. No other commerce is opted in.
insert into public.reward_offers(business_id,points_cost,discount_amount,is_active)
 select b.id,40,1000,true from public.businesses b join public.business_entitlements e on e.business_id=b.id
 where b.slug='valhalla-space' and b.is_active and e.loyalty_enabled;

-- One balance, derived from immutable credits/reversals minus immutable claims.
-- Issuing a voucher spends points; using it must never charge them a second time.
create function private.reward_balance(p_business uuid,p_customer uuid)
returns numeric language sql stable security invoker set search_path='' as $$
 select coalesce((select sum(points_delta) from public.point_transactions where business_id=p_business and customer_id=p_customer),0)
      - coalesce((select sum(points_cost) from public.reward_redemptions where business_id=p_business and customer_id=p_customer),0)
$$;
revoke all on function private.reward_balance(uuid,uuid) from public,anon,authenticated,service_role;

-- Serialize ALL point writers and voucher issuance for the same customer.
-- The existing credit/reversal RPCs already run as trusted economic functions.
create function private.lock_reward_balance()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 perform 1 from public.profiles where id=new.customer_id for update;
 return new;
end;
$$;
revoke all on function private.lock_reward_balance() from public,anon,authenticated,service_role;
create trigger point_transactions_reward_lock before insert on public.point_transactions
 for each row execute function private.lock_reward_balance();
create trigger reward_redemptions_immutable before update or delete on public.reward_redemptions
 for each row execute function private.prevent_economic_mutation();
create trigger reward_redemptions_no_truncate before truncate on public.reward_redemptions
 for each statement execute function private.prevent_economic_mutation();
create trigger reward_uses_immutable before update or delete on public.reward_redemption_uses
 for each row execute function private.prevent_economic_mutation();
create trigger reward_uses_no_truncate before truncate on public.reward_redemption_uses
 for each statement execute function private.prevent_economic_mutation();

create function private.reward_user()
returns uuid language plpgsql stable security invoker set search_path='' as $$
declare caller uuid:=auth.uid();
begin
 if caller is null then raise exception using errcode='PT401',message='authentication_required'; end if;
 if not exists(select 1 from auth.users u where u.id=caller and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())) then
  raise exception using errcode='PT403',message='confirmed_identity_required';
 end if;
 return caller;
end;
$$;
revoke all on function private.reward_user() from public,anon,authenticated,service_role;

-- Called only after self/commerce authorization. Never expose customer UUID/email.
create function private.reward_receipt(p_id uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('id',r.id,'business_id',r.business_id,'points_cost',r.points_cost::text,
 'discount_amount',r.discount_amount::text,'created_at',r.created_at,'status',case when u.redemption_id is null then 'available' else 'used' end,
 'used_at',u.created_at,'applied_discount',u.applied_discount::text)
 from public.reward_redemptions r left join public.reward_redemption_uses u on u.redemption_id=r.id where r.id=p_id
$$;
revoke all on function private.reward_receipt(uuid) from public,anon,authenticated,service_role;

create function private.my_rewards(p_business uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare caller uuid:=private.reward_user(); offer jsonb; vouchers jsonb;
begin
 if not exists(select 1 from public.businesses where id=p_business) then raise exception using errcode='PT404',message='business_not_found'; end if;
 select jsonb_build_object('points_cost',o.points_cost::text,'discount_amount',o.discount_amount::text,
 'enabled',o.is_active and b.is_active and e.loyalty_enabled and coalesce(s.points_enabled,false)) into offer
 from public.reward_offers o join public.businesses b on b.id=o.business_id join public.business_entitlements e on e.business_id=b.id
 left join public.loyalty_settings s on s.business_id=b.id where o.business_id=p_business;
 select coalesce(jsonb_agg(private.reward_receipt(r.id) order by r.created_at desc,r.id desc),'[]'::jsonb) into vouchers
 from public.reward_redemptions r where r.business_id=p_business and r.customer_id=caller;
 return jsonb_build_object('business_id',p_business,'balance',private.reward_balance(p_business,caller)::text,'offer',offer,'vouchers',vouchers);
end;
$$;

create function private.claim_reward(p_business uuid,p_request uuid)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare caller uuid:=private.reward_user(); offer public.reward_offers; existing public.reward_redemptions; result_id uuid;
begin
 if p_request is null then raise exception using errcode='PT400',message='request_id_required'; end if;
 -- Same lock order as point operations: business/configuration before profile.
 perform 1 from public.businesses where id=p_business for share;
 perform 1 from public.business_entitlements where business_id=p_business for share;
 perform 1 from public.loyalty_settings where business_id=p_business for share;
 select * into offer from public.reward_offers where business_id=p_business for share;
 perform 1 from public.profiles where id=caller for update;
 select * into existing from public.reward_redemptions where business_id=p_business and customer_id=caller and request_id=p_request;
 if found then return private.reward_receipt(existing.id); end if;
 if offer.business_id is null or not offer.is_active or not exists(select 1 from public.businesses b join public.business_entitlements e on e.business_id=b.id
  join public.loyalty_settings s on s.business_id=b.id where b.id=p_business and b.is_active and e.loyalty_enabled and s.points_enabled) then
  raise exception using errcode='PT403',message='redemption_unavailable';
 end if;
 if private.reward_balance(p_business,caller)<offer.points_cost then raise exception using errcode='PT409',message='insufficient_points'; end if;
 insert into public.reward_redemptions(business_id,customer_id,request_id,points_cost,discount_amount)
 values(p_business,caller,p_request,offer.points_cost,offer.discount_amount) returning id into result_id;
 return private.reward_receipt(result_id);
end;
$$;

create function private.lookup_reward_voucher(p_business uuid,p_voucher uuid)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
begin
 perform private.reward_user();
 perform private.loyalty_operator(p_business,false,true);
 perform 1 from public.businesses where id=p_business and is_active for share;
 if not found then raise exception using errcode='PT403',message='business_inactive'; end if;
 if not exists(select 1 from public.reward_redemptions where id=p_voucher and business_id=p_business) then
  raise exception using errcode='PT404',message='voucher_not_found';
 end if;
 return private.reward_receipt(p_voucher);
end;
$$;
create function private.use_reward_voucher(p_business uuid,p_voucher uuid,p_request uuid,p_total jsonb,p_reference text)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare caller uuid:=private.reward_user(); original public.reward_redemptions; prior public.reward_redemption_uses;
 total numeric:=private.parse_paid_amount(p_total); ref text:=btrim(p_reference);
begin
 perform private.loyalty_operator(p_business,false,true);
 perform 1 from public.businesses where id=p_business and is_active for share;
 if not found then raise exception using errcode='PT403',message='business_inactive'; end if;
 if p_request is null or ref is null or char_length(ref) not between 1 and 120 then raise exception using errcode='PT400',message='invalid_reference_or_request'; end if;
 select * into original from public.reward_redemptions where id=p_voucher and business_id=p_business for update;
 if not found then raise exception using errcode='PT404',message='voucher_not_found'; end if;
 if original.customer_id=caller then raise exception using errcode='PT403',message='self_validation_forbidden'; end if;
 select * into prior from public.reward_redemption_uses where business_id=p_business and request_id=p_request;
 if found then
  if prior.redemption_id<>p_voucher or prior.actor_id<>caller or prior.purchase_total<>total or prior.reference<>ref then
   raise exception using errcode='PT409',message='idempotency_conflict';
  end if;
  return private.reward_receipt(p_voucher);
 end if;
 if exists(select 1 from public.reward_redemption_uses where redemption_id=p_voucher) then raise exception using errcode='PT409',message='voucher_already_used'; end if;
 insert into public.reward_redemption_uses(redemption_id,business_id,actor_id,request_id,purchase_total,applied_discount,reference)
 values(p_voucher,p_business,caller,p_request,total,least(total,original.discount_amount),ref);
 return private.reward_receipt(p_voucher);
end;
$$;

-- Existing point screen must show spendable balance, not gross earned points.
create or replace function private.my_loyalty(business_id uuid,before_time timestamptz,before_id uuid,page_size integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); balance numeric; history jsonb;
begin
 if actor is null then raise exception using errcode='PT401',message='authentication_required'; end if;
 if page_size is null or page_size not between 1 and 100 or ((before_time is null)<>(before_id is null)) then
  raise exception using errcode='PT400',message='invalid_pagination';
 end if;
 balance:=private.reward_balance(business_id,actor);
 select coalesce(jsonb_agg(private.loyalty_receipt(q::public.point_transactions) order by q.created_at desc,q.id desc),'[]'::jsonb) into history
 from(select t.* from public.point_transactions t where t.business_id=my_loyalty.business_id and t.customer_id=actor
 and(before_time is null or(t.created_at,t.id)<(before_time,before_id)) order by t.created_at desc,t.id desc limit page_size) q;
 return jsonb_build_object('business_id',business_id,'balance',balance::text,'history',history);
end;
$$;

create function public.get_my_rewards(business_id uuid) returns jsonb language sql stable security invoker set search_path='' as $$select private.my_rewards($1)$$;
create function public.claim_reward(business_id uuid,request_id uuid) returns jsonb language sql volatile security invoker set search_path='' as $$select private.claim_reward($1,$2)$$;
create function public.lookup_reward_voucher(business_id uuid,voucher_id uuid) returns jsonb language sql volatile security invoker set search_path='' as $$select private.lookup_reward_voucher($1,$2)$$;
create function public.use_reward_voucher(business_id uuid,voucher_id uuid,request_id uuid,purchase_total jsonb,reference text) returns jsonb language sql volatile security invoker set search_path='' as $$select private.use_reward_voucher($1,$2,$3,$4,$5)$$;
revoke all on function private.my_rewards(uuid),private.claim_reward(uuid,uuid),private.lookup_reward_voucher(uuid,uuid),private.use_reward_voucher(uuid,uuid,uuid,jsonb,text),
 public.get_my_rewards(uuid),public.claim_reward(uuid,uuid),public.lookup_reward_voucher(uuid,uuid),public.use_reward_voucher(uuid,uuid,uuid,jsonb,text)
 from public,anon,authenticated,service_role;
grant execute on function private.my_rewards(uuid),private.claim_reward(uuid,uuid),private.lookup_reward_voucher(uuid,uuid),private.use_reward_voucher(uuid,uuid,uuid,jsonb,text),
 public.get_my_rewards(uuid),public.claim_reward(uuid,uuid),public.lookup_reward_voucher(uuid,uuid),public.use_reward_voucher(uuid,uuid,uuid,jsonb,text) to authenticated;
commit;
