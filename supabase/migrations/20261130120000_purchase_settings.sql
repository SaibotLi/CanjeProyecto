begin;
create table public.purchase_settings (
 business_id uuid primary key references public.businesses(id),
 enabled boolean not null default false,
 require_table boolean not null default false,
 item_ids uuid[] not null default '{}'
);
alter table public.purchase_settings enable row level security;
revoke all on public.purchase_settings from public,anon,authenticated,service_role;
alter table public.purchase_requests add column customer_name text, add column table_number integer check(table_number between 1 and 9999);
insert into public.purchase_settings(business_id,enabled,require_table,item_ids)
select b.id,true,false,array(select m.id from public.menu_items m where m.business_id=b.id and m.is_active) from public.businesses b where b.slug='valhalla-space';
create function private.get_purchase_settings(p_business uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('enabled',coalesce(s.enabled,false),'require_table',coalesce(s.require_table,false),'item_ids',coalesce(to_jsonb(s.item_ids),'[]'::jsonb)) from public.businesses b left join public.purchase_settings s on s.business_id=b.id where b.id=p_business and b.is_active
$$;
create function public.get_purchase_settings(business_id uuid) returns jsonb language sql stable security invoker set search_path='' as $$ select private.get_purchase_settings(business_id) $$;
create function private.save_purchase_settings(p_business uuid,p_enabled boolean,p_table boolean,p_items uuid[]) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform private.reward_user();
 perform private.loyalty_operator(p_business,true,true);
 if p_enabled is null or p_table is null or p_items is null or cardinality(p_items)>1000 or exists(select 1 from unnest(p_items) i where not exists(select 1 from public.menu_items m where m.id=i and m.business_id=p_business)) then raise exception using errcode='PT400',message='invalid_settings'; end if;
 insert into public.purchase_settings values(p_business,p_enabled,p_table,p_items) on conflict(business_id) do update set enabled=excluded.enabled,require_table=excluded.require_table,item_ids=excluded.item_ids;
 return private.get_purchase_settings(p_business);
end $$;
create function public.save_purchase_settings(business_id uuid,enabled boolean,require_table boolean,item_ids uuid[]) returns jsonb language sql security invoker set search_path='' as $$ select private.save_purchase_settings(business_id,enabled,require_table,item_ids) $$;
alter function private.submit_purchase_request(uuid,uuid,jsonb) rename to submit_purchase_request_core;
revoke all on function private.submit_purchase_request_core(uuid,uuid,jsonb) from public,anon,authenticated,service_role;
create function private.submit_purchase_request(p_business uuid,p_request uuid,p_items jsonb,p_name text,p_table integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare caller uuid:=private.reward_user(); cfg public.purchase_settings; result jsonb; existing public.purchase_requests;
begin
 if exists(select 1 from public.business_memberships m where m.business_id=p_business and m.user_id=caller and m.role in ('admin','staff')) then raise exception using errcode='PT403',message='staff_cannot_order'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_business::text || ':' || caller::text,0));
 select * into existing from public.purchase_requests where business_id=p_business and customer_id=caller and request_id=p_request;
 if found then return to_jsonb(existing); end if;
 select * into cfg from public.purchase_settings where business_id=p_business for share;
 if not found or not cfg.enabled then raise exception using errcode='PT403',message='orders_disabled'; end if;
 if p_name is null or char_length(btrim(p_name)) not between 2 and 80 or (cfg.require_table and (p_table is null or p_table not between 1 and 9999)) then raise exception using errcode='PT400',message='invalid_order_identity'; end if;
 if jsonb_typeof(p_items) is distinct from 'array' then raise exception using errcode='PT400',message='invalid_order'; end if;
 if exists(select 1 from jsonb_array_elements(p_items) x where not coalesce((x->>'item_id')::uuid=any(cfg.item_ids),false)) then raise exception using errcode='PT400',message='product_not_orderable'; end if;
 result:=private.submit_purchase_request_core(p_business,p_request,p_items);
 update public.purchase_requests set customer_name=btrim(p_name),table_number=case when cfg.require_table then p_table else null end where id=(result->>'id')::uuid returning to_jsonb(purchase_requests) into result;
 return result;
end $$;
create or replace function public.submit_purchase_request(business_id uuid,request_id uuid,items jsonb) returns jsonb language sql security invoker set search_path='' as $$ select private.submit_purchase_request(business_id,request_id,items,null::text,null::integer) $$;
create function public.submit_purchase_request(business_id uuid,request_id uuid,items jsonb,customer_name text,table_number integer) returns jsonb language sql security invoker set search_path='' as $$ select private.submit_purchase_request(business_id,request_id,items,customer_name,table_number) $$;
revoke all on function private.get_purchase_settings(uuid),public.get_purchase_settings(uuid),private.save_purchase_settings(uuid,boolean,boolean,uuid[]),public.save_purchase_settings(uuid,boolean,boolean,uuid[]),public.submit_purchase_request(uuid,uuid,jsonb),private.submit_purchase_request(uuid,uuid,jsonb,text,integer),public.submit_purchase_request(uuid,uuid,jsonb,text,integer) from public,anon,authenticated,service_role;
grant execute on function private.get_purchase_settings(uuid),public.get_purchase_settings(uuid) to anon,authenticated;
grant execute on function private.save_purchase_settings(uuid,boolean,boolean,uuid[]),public.save_purchase_settings(uuid,boolean,boolean,uuid[]),public.submit_purchase_request(uuid,uuid,jsonb),private.submit_purchase_request(uuid,uuid,jsonb,text,integer),public.submit_purchase_request(uuid,uuid,jsonb,text,integer) to authenticated;
notify pgrst,'reload schema';
commit;
