begin;
create table public.purchase_requests (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.businesses(id),
 customer_id uuid not null references public.profiles(id),
 request_id uuid not null,
 items jsonb not null,
 total numeric(14,2) not null check(total >= 0),
 points bigint not null check(points >= 0),
 status text not null check(status in ('pending','approved','rejected','expired','spam')),
 created_at timestamptz not null default now(),
 decided_at timestamptz,
 unique(business_id,customer_id,request_id)
);
alter table public.purchase_requests enable row level security;
revoke all on public.purchase_requests from public,anon,authenticated,service_role;
create index purchase_requests_customer_time on public.purchase_requests(business_id,customer_id,created_at desc);
create index purchase_requests_inbox on public.purchase_requests(business_id,status,created_at);
create function private.submit_purchase_request(p_business uuid,p_request uuid,p_items jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 caller uuid := private.reward_user();
 row_data public.purchase_requests;
 line jsonb;
 item record;
 qty integer;
 total_amount numeric := 0;
 divisor numeric;
 snapshot jsonb := '[]'::jsonb;
begin
 if p_request is null or jsonb_typeof(p_items) is distinct from 'array' then raise exception using errcode='PT400',message='invalid_order'; end if;
 if jsonb_array_length(p_items) not between 1 and 50 then raise exception using errcode='PT400',message='invalid_order'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_business::text || ':' || caller::text,0));
 select * into row_data from public.purchase_requests where business_id=p_business and customer_id=caller and request_id=p_request;
 if found then return to_jsonb(row_data); end if;
 select s.currency_per_point into divisor from public.loyalty_settings s join public.businesses b on b.id=s.business_id join public.business_entitlements e on e.business_id=b.id where b.id=p_business and b.is_active and e.loyalty_enabled and s.points_enabled;
 if not found then raise exception using errcode='PT403',message='loyalty_unavailable'; end if;
 if (select count(*) from public.purchase_requests where business_id=p_business and customer_id=caller and created_at>now()-interval '1 hour' and status in ('pending','rejected','expired','spam'))>=2 then
   insert into public.purchase_requests(business_id,customer_id,request_id,items,total,points,status) values(p_business,caller,p_request,'[]',0,0,'spam') returning * into row_data;
   return to_jsonb(row_data);
 end if;
 for line in select value from jsonb_array_elements(p_items) loop
   if coalesce(line->>'quantity','') !~ '^[1-9][0-9]?$' then raise exception using errcode='PT400',message='invalid_quantity'; end if;
   qty := (line->>'quantity')::integer;
   select m.id,m.name,m.price_amount into item from public.menu_items m join public.menu_categories c on c.id=m.category_id and c.business_id=m.business_id where m.id=(line->>'item_id')::uuid and m.business_id=p_business and m.is_active and m.is_available and c.is_active;
   if not found or item.price_amount<=0 or exists(select 1 from jsonb_array_elements(snapshot) x where x->>'item_id'=item.id::text) then raise exception using errcode='PT400',message='invalid_product'; end if;
   total_amount := total_amount + item.price_amount*qty;
   snapshot := snapshot || jsonb_build_array(jsonb_build_object('item_id',item.id,'name',item.name,'quantity',qty,'price',item.price_amount));
 end loop;
 insert into public.purchase_requests(business_id,customer_id,request_id,items,total,points,status) values(p_business,caller,p_request,snapshot,total_amount,floor(total_amount/divisor),'pending') returning * into row_data;
 return to_jsonb(row_data);
end $$;
create function private.list_purchase_requests(p_business uuid,p_staff boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare caller uuid := private.reward_user(); result jsonb; count_pending bigint := 0; count_rewards bigint := 0;
begin
 if p_staff then perform private.loyalty_operator(p_business,false,true); end if;
 update public.purchase_requests set status='expired' where business_id=p_business and status='pending' and created_at<=now()-interval '1 hour' and (p_staff or customer_id=caller);
 select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc),'[]') into result from (
 select r.*,p.display_name from public.purchase_requests r join public.profiles p on p.id=r.customer_id where r.business_id=p_business and (p_staff or r.customer_id=caller) order by case when r.status='pending' then 0 when r.status='spam' then 2 else 1 end,r.created_at desc limit 100
 ) q;
 if p_staff then
 select count(*) into count_pending from public.purchase_requests where business_id=p_business and status='pending';
 select count(*) into count_rewards from public.reward_redemptions r where r.business_id=p_business and not exists(select 1 from public.reward_redemption_uses u where u.business_id=r.business_id and u.redemption_id=r.id);
 end if;
 return jsonb_build_object('rows',result,'pending',count_pending,'rewards',count_rewards);
end $$;
create function private.decide_purchase_request(p_business uuid,p_id uuid,p_accept boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare caller uuid := private.reward_user(); r public.purchase_requests; code text; credited jsonb;
begin
 perform private.loyalty_operator(p_business,false,true);
 select * into r from public.purchase_requests where business_id=p_business and id=p_id for update;
 if not found or (p_accept and r.customer_id=caller) then raise exception using errcode='PT403',message='invalid_order'; end if;
 if r.status<>'pending' then return to_jsonb(r); end if;
 if r.created_at<=now()-interval '1 hour' then
 update public.purchase_requests set status='expired' where id=r.id returning * into r; return to_jsonb(r);
 end if;
 if p_accept then
 select customer_code into code from public.profiles where id=r.customer_id;
 credited := private.credit_points(p_business,code,to_jsonb(r.total::text),r.id,'Solicitud de compra');
 end if;
 update public.purchase_requests set status=case when p_accept then 'approved' else 'rejected' end,points=case when p_accept then (credited->>'points_delta')::bigint else points end,decided_at=now() where id=r.id returning * into r;
 return to_jsonb(r);
end $$;
create function public.submit_purchase_request(business_id uuid,request_id uuid,items jsonb) returns jsonb language sql security invoker set search_path='' as $$ select private.submit_purchase_request(business_id,request_id,items) $$;
create function public.list_purchase_requests(business_id uuid,staff boolean) returns jsonb language sql security invoker set search_path='' as $$ select private.list_purchase_requests(business_id,staff) $$;
create function public.decide_purchase_request(business_id uuid,order_id uuid,accept boolean) returns jsonb language sql security invoker set search_path='' as $$ select private.decide_purchase_request(business_id,order_id,accept) $$;
revoke all on function private.submit_purchase_request(uuid,uuid,jsonb),private.list_purchase_requests(uuid,boolean),private.decide_purchase_request(uuid,uuid,boolean),public.submit_purchase_request(uuid,uuid,jsonb),public.list_purchase_requests(uuid,boolean),public.decide_purchase_request(uuid,uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function private.submit_purchase_request(uuid,uuid,jsonb),private.list_purchase_requests(uuid,boolean),private.decide_purchase_request(uuid,uuid,boolean),public.submit_purchase_request(uuid,uuid,jsonb),public.list_purchase_requests(uuid,boolean),public.decide_purchase_request(uuid,uuid,boolean) to authenticated;
notify pgrst,'reload schema';
commit;


