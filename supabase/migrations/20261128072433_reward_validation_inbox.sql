begin;
-- Only current operators may see this commerce's available vouchers.
-- Minimal customer identification, no email, auth id or other commerce data.
create function private.list_reward_vouchers(p_business uuid,p_before_time timestamptz,p_before_id uuid,p_limit integer)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare caller uuid:=private.reward_user(); result jsonb;
begin
 perform private.loyalty_operator(p_business,false,false);
 if not exists(select 1 from public.businesses where id=p_business and is_active) then
  raise exception using errcode='PT403',message='business_inactive';
 end if;
 if p_limit is null or p_limit not between 1 and 50 or ((p_before_time is null)<>(p_before_id is null)) then
  raise exception using errcode='PT400',message='invalid_pagination';
 end if;
 with page as (
  select r.id,r.created_at,p.display_name,p.customer_code
  from public.reward_redemptions r join public.profiles p on p.id=r.customer_id
  where r.business_id=p_business and r.customer_id<>caller
   and not exists(select 1 from public.reward_redemption_uses u where u.redemption_id=r.id)
   and(p_before_time is null or(r.created_at,r.id)<(p_before_time,p_before_id))
  order by r.created_at desc,r.id desc limit p_limit+1
 ) select jsonb_build_object('business_id',p_business,'has_more',(select count(*)>p_limit from page),
  'vouchers',(select coalesce(jsonb_agg(private.reward_receipt(x.id)||jsonb_build_object('display_name',x.display_name,'customer_code',x.customer_code) order by x.created_at desc,x.id desc),'[]'::jsonb)
    from(select * from page order by created_at desc,id desc limit p_limit)x)) into result;
 return result;
end;
$$;
create function public.list_reward_vouchers(business_id uuid,before_time timestamptz default null,before_id uuid default null,page_size integer default 20)
returns jsonb language sql volatile security invoker set search_path='' as $$select private.list_reward_vouchers($1,$2,$3,$4)$$;
revoke all on function private.list_reward_vouchers(uuid,timestamptz,uuid,integer),public.list_reward_vouchers(uuid,timestamptz,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function private.list_reward_vouchers(uuid,timestamptz,uuid,integer),public.list_reward_vouchers(uuid,timestamptz,uuid,integer) to authenticated;
commit;
