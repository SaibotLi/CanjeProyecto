begin;

alter policy menu_images_business_insert on storage.objects
  with check (
    bucket_id = 'menu-images' and storage.allow_only_operation('object.upload')
    and char_length(name) in (77, 78)
    and name collate "C" ~ E'\\A[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|jpeg|png|webp|avif)\\Z'
    and (user_metadata is null or user_metadata = '{}'::jsonb)
    and (metadata->>'mimetype') = case storage.extension(name)
      when 'jpg' then 'image/jpeg' when 'jpeg' then 'image/jpeg'
      when 'png' then 'image/png' when 'webp' then 'image/webp'
      when 'avif' then 'image/avif' end
    and exists (
      select 1 from public.businesses as business
      where business.id::text = (storage.foldername(objects.name))[1]
        and business.is_active
        and (private.is_business_admin(business.id) or (
          (select auth.jwt()->>'aal') = 'aal2' and private.is_platform_admin()
          and (select auth.uid()) is not null
        ))
    )
  );


create function private.platform_set_business_logo(p_business uuid, p_path text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_platform_onboarding_admin();
  if p_path is null or split_part(p_path, '/', 1) <> p_business::text
    or not exists (
      select 1 from storage.objects o where o.bucket_id = 'menu-images'
        and o.name = p_path and o.owner_id = auth.uid()::text
    ) then
    raise exception using errcode = 'PT400', message = 'invalid_business_logo';
  end if;
  perform 1 from public.businesses where id = p_business and is_active for share;
  if not found then raise exception using errcode = 'PT404', message = 'business_unavailable'; end if;
  update public.business_presentation set logo_path = p_path where business_id = p_business;
  if not found then raise exception using errcode = 'PT404', message = 'business_unavailable'; end if;
end;
$$;

create function public.platform_set_business_logo(p_business uuid, p_path text)
returns void language sql security invoker set search_path = '' as $$
  select private.platform_set_business_logo(p_business, p_path)
$$;

revoke all on function private.platform_set_business_logo(uuid,text), public.platform_set_business_logo(uuid,text)
  from public, anon, authenticated, service_role;
grant execute on function private.platform_set_business_logo(uuid,text), public.platform_set_business_logo(uuid,text) to authenticated;

commit;
