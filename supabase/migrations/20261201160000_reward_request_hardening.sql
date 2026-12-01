begin;
-- Operational state is separate from the immutable economic voucher. No legacy backfill.
create table if not exists private.reward_request_state (
 redemption_id uuid primary key references public.reward_redemptions(id) on delete restrict,
 business_id uuid not null references public.businesses(id) on delete restrict,
 customer_id uuid not null references public.profiles(id) on delete restrict,
 status text not null check(status in ('pending','used','rejected','expired')),
 created_at timestamptz not null default clock_timestamp(),
 expires_at timestamptz not null,
 closed_at timestamptz,
 decided_by uuid references public.profiles(id),
 check(expires_at>created_at),check((status='pending')=(closed_at is null))
);
create unique index if not exists reward_one_pending_customer on private.reward_request_state(business_id,customer_id) where status='pending';
create index if not exists reward_pending_expiry on private.reward_request_state(business_id,expires_at) where status='pending';
create table if not exists private.reward_refunds (
 redemption_id uuid primary key references public.reward_redemptions(id) on delete restrict,
 created_at timestamptz not null default clock_timestamp(),
 reason text not null check(reason in ('rejected','expired'))
);
create table if not exists private.reward_attempts (
 business_id uuid not null references public.businesses(id), customer_id uuid not null references public.profiles(id),
 window_started timestamptz not null, attempts integer not null check(attempts>0),
 blocked_until timestamptz, primary key(business_id,customer_id)
);
create table if not exists private.reward_spam (
 id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses(id),
 customer_id uuid not null references public.profiles(id),created_at timestamptz not null default clock_timestamp(),
 spam_hour timestamptz not null,blocked_until timestamptz not null,
 unique(business_id,customer_id,spam_hour)
);
create index if not exists reward_spam_recent on private.reward_spam(business_id,customer_id,created_at desc);
create table if not exists private.reward_decision_keys (
 business_id uuid not null references public.businesses(id),request_id uuid not null,
 redemption_id uuid not null references public.reward_redemptions(id),actor_id uuid not null references public.profiles(id),
 action text not null check(action in ('reject','deliver')),primary key(business_id,request_id)
);
alter table private.reward_request_state enable row level security;
alter table private.reward_refunds enable row level security;
alter table private.reward_attempts enable row level security;
alter table private.reward_spam enable row level security;
alter table private.reward_decision_keys enable row level security;
revoke all on private.reward_request_state,private.reward_refunds,private.reward_attempts,private.reward_spam,private.reward_decision_keys from public,anon,authenticated,service_role;
do $$ begin
 if not exists(select 1 from pg_trigger where tgrelid='private.reward_refunds'::regclass and tgname='reward_refunds_immutable') then
 create trigger reward_refunds_immutable before update or delete on private.reward_refunds for each row execute function private.prevent_economic_mutation();
 create trigger reward_refunds_no_truncate before truncate on private.reward_refunds for each statement execute function private.prevent_economic_mutation();
 end if;
end $$;

create or replace function private.reward_queue_lock(p_business uuid) returns void
language sql volatile security definer set search_path='' as $$
 select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('reward-queue:'||p_business::text,0));
$$;
create or replace function private.expire_reward_requests(p_business uuid) returns void
language plpgsql volatile security definer set search_path='' as $$
declare r record;
begin
 perform private.reward_queue_lock(p_business);
 for r in select s.* from private.reward_request_state s where s.business_id=p_business and s.status='pending' and s.expires_at<=clock_timestamp() order by s.customer_id,s.redemption_id for update loop
  if exists(select 1 from public.reward_redemption_uses where redemption_id=r.redemption_id) then raise exception 'reward_state_inconsistent';end if;
  insert into private.reward_refunds(redemption_id,reason) values(r.redemption_id,'expired') on conflict do nothing;
  update private.reward_request_state set status='expired',closed_at=clock_timestamp() where redemption_id=r.redemption_id;
 end loop;
end $$;

create or replace function private.reward_balance(p_business uuid,p_customer uuid) returns numeric
language sql stable security invoker set search_path='' as $$
 select coalesce((select sum(points_delta) from public.point_transactions where business_id=p_business and customer_id=p_customer),0)
 +coalesce((select sum(points_awarded) from public.achievement_point_claims where business_id=p_business and customer_id=p_customer),0)
 +coalesce((select sum(points_awarded) from public.ranking_period_awards where business_id=p_business and customer_id=p_customer),0)
 -coalesce((select sum(points_cost) from public.reward_redemptions where business_id=p_business and customer_id=p_customer),0)
 +coalesce((select sum(r.points_cost) from private.reward_refunds f join public.reward_redemptions r on r.id=f.redemption_id where r.business_id=p_business and r.customer_id=p_customer),0);
$$;

create or replace function private.claim_reward_pre_guard(p_business uuid, p_request uuid, p_offer uuid default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  caller uuid := private.reward_user();
  offer public.reward_offers;
  existing public.reward_redemptions;
  result_id uuid;
begin
  if p_request is null then raise exception using errcode = 'PT400', message = 'request_id_required'; end if;
  perform 1 from public.businesses where id = p_business for share;
  perform 1 from public.business_entitlements where business_id = p_business for share;
  perform 1 from public.loyalty_settings where business_id = p_business for share;
  if p_offer is not null then
    select * into offer from public.reward_offers where business_id = p_business and id = p_offer for share;
  else
    select * into offer from public.reward_offers where business_id = p_business and is_active order by display_order asc, points_cost asc, id asc limit 1 for share;
  end if;
  perform 1 from public.profiles where id = caller for update;
  select * into existing from public.reward_redemptions where business_id = p_business and customer_id = caller and request_id = p_request;
  if found then
    if p_offer is not null and existing.offer_id is distinct from p_offer then
      raise exception using errcode = 'PT409', message = 'idempotency_conflict';
    end if;
    return private.reward_receipt(existing.id);
  end if;
  if offer.id is null or not offer.is_active or not exists(
    select 1 from public.businesses b join public.business_entitlements e on e.business_id = b.id
    join public.loyalty_settings s on s.business_id = b.id
    where b.id = p_business and b.is_active and e.loyalty_enabled and s.points_enabled
  ) then
    raise exception using errcode = 'PT403', message = 'redemption_unavailable';
  end if;
  if private.reward_balance(p_business, caller) < offer.points_cost then
    raise exception using errcode = 'PT409', message = 'insufficient_points';
  end if;
  insert into public.reward_redemptions (
    business_id, customer_id, request_id, offer_id, reward_title, reward_description, reward_type, points_cost, discount_amount
  ) values (
    p_business, caller, p_request, offer.id, offer.title, offer.description, offer.reward_type, offer.points_cost, offer.discount_amount
  ) returning id into result_id;
  return private.reward_receipt(result_id);
end;
$$;

create or replace function private.my_rewards_pre_guard(p_business uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  caller uuid := private.reward_user();
  enabled_flag boolean := false;
  divisor numeric := 100;
  offers jsonb;
  vouchers jsonb;
begin
  select (b.is_active and e.loyalty_enabled and coalesce(s.points_enabled, false)), coalesce(s.currency_per_point, 100)
    into enabled_flag, divisor
  from public.businesses b
  left join public.business_entitlements e on e.business_id = b.id
  left join public.loyalty_settings s on s.business_id = b.id
  where b.id = p_business;
  if not found then raise exception using errcode = 'PT404', message = 'business_not_found'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', o.id,
    'title', o.title,
    'description', o.description,
    'reward_type', o.reward_type,
    'points_cost', o.points_cost::text,
    'discount_amount', o.discount_amount::text,
    'display_order', o.display_order,
    'enabled', o.is_active and enabled_flag
  ) order by o.display_order asc, o.points_cost asc, o.id asc), '[]'::jsonb) into offers
  from public.reward_offers o
  where o.business_id = p_business and o.is_active;

  select coalesce(jsonb_agg(private.reward_receipt(r.id) order by r.created_at desc, r.id desc), '[]'::jsonb) into vouchers
  from public.reward_redemptions r
  where r.business_id = p_business and r.customer_id = caller;

  return jsonb_build_object(
    'business_id', p_business,
    'balance', private.reward_balance(p_business, caller)::text,
    'points_enabled', enabled_flag,
    'currency_per_point', divisor::text,
    'offers', offers,
    'vouchers', vouchers
  );
end;
$$;

create or replace function private.use_reward_voucher_pre_guard(
  p_business uuid, p_voucher uuid, p_request uuid, p_total jsonb default null, p_reference text default null
)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  caller uuid := private.reward_user();
  original public.reward_redemptions;
  prior public.reward_redemption_uses;
  total numeric := null;
  applied numeric := null;
  ref text := nullif(btrim(coalesce(p_reference, '')), '');
begin
  perform private.loyalty_operator(p_business, false, true);
  perform 1 from public.businesses where id = p_business and is_active for share;
  if not found then raise exception using errcode = 'PT403', message = 'business_inactive'; end if;
  if p_request is null or (ref is not null and char_length(ref) > 120) then
    raise exception using errcode = 'PT400', message = 'invalid_reference_or_request';
  end if;
  select * into original from public.reward_redemptions where id = p_voucher and business_id = p_business for update;
  if not found then raise exception using errcode = 'PT404', message = 'voucher_not_found'; end if;
  if original.customer_id = caller then raise exception using errcode = 'PT403', message = 'self_validation_forbidden'; end if;

  if original.reward_type = 'discount' then
    total := private.parse_paid_amount(p_total);
    applied := least(total, original.discount_amount);
  elsif p_total is not null and pg_catalog.jsonb_typeof(p_total) <> 'null' then
    total := private.parse_paid_amount(p_total);
    applied := null;
    -- Non-discount rewards don't record an applied cash discount; keep purchase_total null so shape check holds.
    total := null;
  end if;

  select * into prior from public.reward_redemption_uses where business_id = p_business and request_id = p_request;
  if found then
    if prior.redemption_id <> p_voucher or prior.actor_id <> caller
      or prior.purchase_total is distinct from total or prior.reference is distinct from ref then
      raise exception using errcode = 'PT409', message = 'idempotency_conflict';
    end if;
    return private.reward_receipt(p_voucher);
  end if;
  if exists(select 1 from public.reward_redemption_uses where redemption_id = p_voucher) then
    raise exception using errcode = 'PT409', message = 'voucher_already_used';
  end if;
  insert into public.reward_redemption_uses (redemption_id, business_id, actor_id, request_id, purchase_total, applied_discount, reference)
  values (p_voucher, p_business, caller, p_request, total, applied, ref);
  return private.reward_receipt(p_voucher);
end;
$$;

create or replace function private.lookup_reward_voucher_pre_guard(p_business uuid,p_voucher uuid)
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
create or replace function private.reward_receipt(p_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('id',r.id,'business_id',r.business_id,'offer_id',r.offer_id,'reward_title',r.reward_title,
 'reward_description',r.reward_description,'reward_type',r.reward_type,'points_cost',r.points_cost::text,'discount_amount',r.discount_amount::text,
 'created_at',r.created_at,'status',case when u.redemption_id is not null then 'used' when s.status in ('rejected','expired') then s.status else 'available' end,
 'used_at',u.created_at,'applied_discount',u.applied_discount::text,'expires_at',s.expires_at,'refunded',f.redemption_id is not null)
 from public.reward_redemptions r left join public.reward_redemption_uses u on u.redemption_id=r.id
 left join private.reward_request_state s on s.redemption_id=r.id left join private.reward_refunds f on f.redemption_id=r.id where r.id=p_id;
$$;

create or replace function private.claim_reward(p_business uuid,p_request uuid,p_offer uuid default null) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare caller uuid:=private.reward_user();r public.reward_redemptions;a private.reward_attempts;result jsonb;t timestamptz;v_id uuid;
begin
 if p_business is null or p_request is null then raise exception using errcode='PT400',message='request_id_required';end if;
 perform private.reward_queue_lock(p_business);
 perform 1 from public.profiles where id=caller for update;
 select * into r from public.reward_redemptions where business_id=p_business and customer_id=caller and request_id=p_request;
 if found then
  if p_offer is not null and r.offer_id is distinct from p_offer then raise exception using errcode='PT409',message='idempotency_conflict';end if;
  perform private.expire_reward_requests(p_business);
  return private.reward_receipt(r.id);
 end if;
 if not exists(select 1 from public.businesses b join public.business_entitlements e on e.business_id=b.id join public.loyalty_settings l on l.business_id=b.id where b.id=p_business and b.is_active and e.loyalty_enabled and l.points_enabled) then raise exception using errcode='PT403',message='redemption_unavailable';end if;
 perform private.expire_reward_requests(p_business);
 t:=clock_timestamp();
 insert into private.reward_attempts(business_id,customer_id,window_started,attempts) values(p_business,caller,t,1)
 on conflict(business_id,customer_id) do update set window_started=case when reward_attempts.window_started<=t-interval '1 minute' then t else reward_attempts.window_started end,
 attempts=case when reward_attempts.window_started<=t-interval '1 minute' then 1 else least(reward_attempts.attempts+1,6) end returning * into a;
 if a.blocked_until>t or a.attempts>5 or (select count(*) from private.reward_request_state where business_id=p_business and customer_id=caller and status in ('rejected','expired') and closed_at>t-interval '1 hour')>=3 then
  if a.blocked_until is null or a.blocked_until<=t then update private.reward_attempts set blocked_until=t+interval '1 hour' where business_id=p_business and customer_id=caller returning * into a;end if;
  if not exists(select 1 from private.reward_spam where business_id=p_business and customer_id=caller and created_at>t-interval '1 hour') then
   insert into private.reward_spam(business_id,customer_id,spam_hour,blocked_until) values(p_business,caller,date_trunc('hour',t),a.blocked_until) on conflict do nothing;
  end if;
  return jsonb_build_object('blocked_reason','reward_spam_blocked','retry_at',a.blocked_until);
 end if;
 if exists(select 1 from public.reward_redemptions x where x.business_id=p_business and x.customer_id=caller and not exists(select 1 from public.reward_redemption_uses u where u.redemption_id=x.id) and not exists(select 1 from private.reward_request_state s where s.redemption_id=x.id and s.status in ('expired','rejected'))) then
  return jsonb_build_object('blocked_reason','pending_reward_exists');
 end if;
 if (select count(*) from public.reward_redemptions x where x.business_id=p_business and not exists(select 1 from public.reward_redemption_uses u where u.redemption_id=x.id) and not exists(select 1 from private.reward_request_state s where s.redemption_id=x.id and s.status in ('expired','rejected')))>=35 then
  return jsonb_build_object('blocked_reason','reward_inbox_full');
 end if;
 begin
  result:=private.claim_reward_pre_guard(p_business,p_request,p_offer);
 exception when sqlstate 'PT409' then
  if SQLERRM='insufficient_points' then return jsonb_build_object('blocked_reason','insufficient_points');else raise;end if;
 when sqlstate 'PT403' then
  if SQLERRM='redemption_unavailable' then return jsonb_build_object('blocked_reason','redemption_unavailable');else raise;end if;
 end;
 v_id:=(result->>'id')::uuid;
 insert into private.reward_request_state(redemption_id,business_id,customer_id,status,created_at,expires_at) values(v_id,p_business,caller,'pending',t,t+interval '60 minutes');
 return private.reward_receipt(v_id);
end $$;

create or replace function private.my_rewards(p_business uuid) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
begin
 perform private.reward_user();
 if not exists(select 1 from public.businesses where id=p_business) then raise exception using errcode='PT404',message='business_not_found';end if;
 perform private.expire_reward_requests(p_business);
 return private.my_rewards_pre_guard(p_business);
end $$;
create or replace function public.get_my_rewards(business_id uuid) returns jsonb language sql volatile security invoker set search_path='' as $$select private.my_rewards($1)$$;

create or replace function private.use_reward_voucher(p_business uuid,p_voucher uuid,p_request uuid,p_total jsonb default null,p_reference text default null) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare caller uuid:=private.reward_user();r public.reward_redemptions;result jsonb;k private.reward_decision_keys;
begin
 perform private.loyalty_operator(p_business,false,true);
 if p_request is null then raise exception using errcode='PT400',message='request_id_required';end if;
 perform private.reward_queue_lock(p_business);
 select * into r from public.reward_redemptions where business_id=p_business and id=p_voucher;
 if not found then raise exception using errcode='PT404',message='voucher_not_found';end if;
 if r.customer_id=caller then raise exception using errcode='PT403',message='self_validation_forbidden';end if;
 perform private.expire_reward_requests(p_business);
 perform 1 from public.profiles where id=r.customer_id for update;
 select * into k from private.reward_decision_keys where business_id=p_business and request_id=p_request;
 if found and (k.redemption_id<>p_voucher or k.actor_id<>caller or k.action<>'deliver') then raise exception using errcode='PT409',message='idempotency_conflict';end if;
 if exists(select 1 from private.reward_request_state where redemption_id=p_voucher and status in ('expired','rejected')) then return private.reward_receipt(p_voucher);end if;
 result:=private.use_reward_voucher_pre_guard(p_business,p_voucher,p_request,p_total,p_reference);
 insert into private.reward_decision_keys values(p_business,p_request,p_voucher,caller,'deliver') on conflict do nothing;
 update private.reward_request_state set status='used',closed_at=clock_timestamp(),decided_by=caller where redemption_id=p_voucher and status='pending';
 return result;
end $$;

create or replace function private.reject_reward_request(p_business uuid,p_voucher uuid,p_request uuid) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare caller uuid:=private.reward_user();r public.reward_redemptions;k private.reward_decision_keys;
begin
 perform private.loyalty_operator(p_business,false,true);
 if p_request is null then raise exception using errcode='PT400',message='request_id_required';end if;
 perform private.reward_queue_lock(p_business);
 select * into r from public.reward_redemptions where business_id=p_business and id=p_voucher;
 if not found then raise exception using errcode='PT404',message='voucher_not_found';end if;
 if r.customer_id=caller then raise exception using errcode='PT403',message='self_validation_forbidden';end if;
 select * into k from private.reward_decision_keys where business_id=p_business and request_id=p_request;
 if found and (k.redemption_id<>p_voucher or k.actor_id<>caller or k.action<>'reject') then raise exception using errcode='PT409',message='idempotency_conflict';end if;
 perform private.expire_reward_requests(p_business);
 perform 1 from public.profiles where id=r.customer_id for update;
 if not exists(select 1 from private.reward_request_state where redemption_id=p_voucher) then raise exception using errcode='PT409',message='legacy_voucher_no_expiry';end if;
 if exists(select 1 from private.reward_request_state where redemption_id=p_voucher and status='pending') then
  insert into private.reward_refunds(redemption_id,reason) values(p_voucher,'rejected');
  update private.reward_request_state set status='rejected',closed_at=clock_timestamp(),decided_by=caller where redemption_id=p_voucher;
 end if;
 insert into private.reward_decision_keys values(p_business,p_request,p_voucher,caller,'reject') on conflict do nothing;
 return private.reward_receipt(p_voucher);
end $$;
create or replace function public.reject_reward_request(business_id uuid,voucher_id uuid,request_id uuid) returns jsonb
language sql volatile security invoker set search_path='' as $$select private.reject_reward_request($1,$2,$3)$$;
create or replace function private.list_reward_requests(p_business uuid,p_filter text,p_before_time timestamptz default null,p_before_id uuid default null,p_limit integer default 20) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare caller uuid:=private.reward_user();rows jsonb;n integer;
begin
 perform private.loyalty_operator(p_business,false,false);
 if not exists(select 1 from public.businesses where id=p_business and is_active) then raise exception using errcode='PT403',message='business_inactive';end if;
 if p_filter is null or p_filter not in ('pending','history','spam') or p_limit is null or p_limit not between 1 and 50 or ((p_before_time is null)<>(p_before_id is null)) then raise exception using errcode='PT400',message='invalid_pagination';end if;
 perform private.expire_reward_requests(p_business);
 if p_filter='spam' then
  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc,q.id desc),'[]') into rows from (
   select s.id,s.created_at,s.blocked_until,p.display_name,p.customer_code from private.reward_spam s join public.profiles p on p.id=s.customer_id where s.business_id=p_business
   and(p_before_time is null or (s.created_at,s.id)<(p_before_time,p_before_id)) order by s.created_at desc,s.id desc limit p_limit+1
  ) q;
  n:=jsonb_array_length(rows);
  select coalesce(jsonb_agg(x.value order by x.ordinality),'[]') into rows from jsonb_array_elements(rows) with ordinality x where x.ordinality<=p_limit;
  return jsonb_build_object('business_id',p_business,'vouchers','[]'::jsonb,'spam',rows,'has_more',n>p_limit);
 end if;
 select coalesce(jsonb_agg(private.reward_receipt(q.id)||jsonb_build_object('display_name',q.display_name,'customer_code',q.customer_code) order by q.created_at desc,q.id desc),'[]') into rows from (
  select r.id,r.created_at,p.display_name,p.customer_code from public.reward_redemptions r join public.profiles p on p.id=r.customer_id
  left join private.reward_request_state s on s.redemption_id=r.id left join public.reward_redemption_uses u on u.redemption_id=r.id
  where r.business_id=p_business and r.customer_id<>caller
  and case when p_filter='pending' then u.redemption_id is null and coalesce(s.status,'pending')='pending' else u.redemption_id is not null or s.status in ('rejected','expired') end
  and(p_before_time is null or (r.created_at,r.id)<(p_before_time,p_before_id)) order by r.created_at desc,r.id desc limit p_limit+1
 ) q;
 n:=jsonb_array_length(rows);
 select coalesce(jsonb_agg(x.value order by x.ordinality),'[]') into rows from jsonb_array_elements(rows) with ordinality x where x.ordinality<=p_limit;
 return jsonb_build_object('business_id',p_business,'vouchers',rows,'spam','[]'::jsonb,'has_more',n>p_limit);
end $$;
create or replace function public.list_reward_requests(business_id uuid,filter text default 'pending',before_time timestamptz default null,before_id uuid default null,page_size integer default 20) returns jsonb
language sql volatile security invoker set search_path='' as $$select private.list_reward_requests($1,$2,$3,$4,$5)$$;
create or replace function private.list_reward_vouchers(p_business uuid,p_before_time timestamptz,p_before_id uuid,p_limit integer) returns jsonb
language sql volatile security definer set search_path='' as $$select private.list_reward_requests($1,'pending',$2,$3,$4)$$;
create or replace function private.lookup_reward_voucher(p_business uuid,p_voucher uuid) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
begin
 perform private.reward_user();perform private.loyalty_operator(p_business,false,true);
 perform private.expire_reward_requests(p_business);
 return private.lookup_reward_voucher_pre_guard(p_business,p_voucher);
end $$;

-- Internal guard/expiry/core functions are owner-only. Public RPC authority stays invoker.
revoke all on function private.reward_queue_lock(uuid),private.expire_reward_requests(uuid),private.claim_reward_pre_guard(uuid,uuid,uuid),private.my_rewards_pre_guard(uuid),private.use_reward_voucher_pre_guard(uuid,uuid,uuid,jsonb,text),private.lookup_reward_voucher_pre_guard(uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function private.reject_reward_request(uuid,uuid,uuid),public.reject_reward_request(uuid,uuid,uuid),private.list_reward_requests(uuid,text,timestamptz,uuid,integer),public.list_reward_requests(uuid,text,timestamptz,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function private.reject_reward_request(uuid,uuid,uuid),public.reject_reward_request(uuid,uuid,uuid),private.list_reward_requests(uuid,text,timestamptz,uuid,integer),public.list_reward_requests(uuid,text,timestamptz,uuid,integer) to authenticated;
commit;
