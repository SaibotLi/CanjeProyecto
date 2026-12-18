begin;

alter table private.business_onboarding
  add column payment_confirmed_at timestamptz,
  add column menu_imported_at timestamptz;

create function public.platform_activate_paid_business(
  p_name text, p_slug text, p_email text, p_loyalty boolean, p_request uuid
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare target uuid;
begin
  target := private.platform_create_business(p_name, p_slug, p_email, p_loyalty, p_request);
  update private.business_onboarding
  set payment_confirmed_at = coalesce(payment_confirmed_at, now())
  where business_id = target;
  return target;
end;
$$;

create function private.is_paid_menu_owner(p_business uuid)
returns boolean language sql stable security invoker set search_path = ''
as $$
  select exists (
    select 1
    from private.business_onboarding o
    join private.business_ownership own on own.business_id = o.business_id
    join public.business_memberships m on m.business_id = o.business_id and m.user_id = own.owner_user_id
    join auth.users u on u.id = own.owner_user_id
    join public.businesses b on b.id = o.business_id
    where o.business_id = p_business and o.payment_confirmed_at is not null
      and own.owner_user_id = auth.uid() and m.role = 'admin' and b.is_active
      and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until <= now())
  )
$$;

create function public.paid_menu_status(p_business uuid)
returns text language sql stable security definer set search_path = ''
as $$
  select case
    when not private.is_paid_menu_owner(p_business) then 'unavailable'
    when b.is_published then 'published'
    when o.menu_imported_at is not null then 'imported'
    else 'ready'
  end
  from private.business_onboarding o join public.businesses b on b.id = o.business_id
  where o.business_id = p_business
$$;

create function public.import_paid_menu(p_business uuid, p_draft jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  onboarding private.business_onboarding%rowtype;
  category record;
  product record;
  category_ids uuid[] := array[]::uuid[];
  new_category uuid;
  category_index integer;
  price numeric;
  appearance jsonb := p_draft->'theme';
begin
  if not private.is_paid_menu_owner(p_business) then
    raise exception using errcode = 'PT403', message = 'paid_owner_required';
  end if;
  perform 1 from public.businesses where id = p_business and is_active for update;
  select * into strict onboarding from private.business_onboarding where business_id = p_business for update;
  if onboarding.menu_imported_at is not null then return; end if;
  perform 1 from private.business_ownership where business_id = p_business for share;
  if not private.is_paid_menu_owner(p_business) then
    raise exception using errcode = 'PT403', message = 'paid_owner_required';
  end if;
  if onboarding.published_at is not null then
    raise exception using errcode = 'PT409', message = 'catalog_already_populated';
  end if;
  if coalesce(octet_length(p_draft::text), 0) not between 1 and 100000
    or p_draft->>'version' is distinct from '1'
    or jsonb_typeof(p_draft->'categories') is distinct from 'array'
    or jsonb_typeof(p_draft->'products') is distinct from 'array'
    or jsonb_typeof(appearance) is distinct from 'object' then
    raise exception using errcode = 'PT400', message = 'invalid_menu_draft';
  end if;
  if jsonb_array_length(p_draft->'categories') not between 1 and 30
    or jsonb_array_length(p_draft->'products') not between 1 and 200 then
    raise exception using errcode = 'PT400', message = 'invalid_menu_draft';
  end if;

  -- Exclude concurrent edits through the regular catalog API during the initial import.
  lock table public.menu_categories, public.menu_items in share row exclusive mode;
  if exists (select 1 from public.menu_categories where business_id = p_business)
    or exists (select 1 from public.menu_items where business_id = p_business) then
    raise exception using errcode = 'PT409', message = 'catalog_already_populated';
  end if;

  update public.business_presentation set
    tagline = coalesce(p_draft->>'tagline', ''),
    template = appearance->>'template', accent = appearance->>'accent',
    card_palette = appearance->>'card_palette', font_preset = appearance->>'font_preset',
    text_tone = appearance->>'text_tone', radius = coalesce(appearance->>'radius', 'soft'),
    backdrop = coalesce(appearance->>'backdrop', 'solid')
  where business_id = p_business;

  for category in select value, ordinality from jsonb_array_elements(p_draft->'categories') with ordinality loop
    if jsonb_typeof(category.value) is distinct from 'string' then
      raise exception using errcode = 'PT400', message = 'invalid_menu_draft';
    end if;
    insert into public.menu_categories(business_id, name, slug, display_order)
    values (p_business, btrim(category.value#>>'{}'), 'categoria-' || category.ordinality, category.ordinality - 1)
    returning id into new_category;
    category_ids := array_append(category_ids, new_category);
  end loop;

  for product in select value, ordinality from jsonb_array_elements(p_draft->'products') with ordinality loop
    if jsonb_typeof(product.value->'category') is distinct from 'number'
      or jsonb_typeof(product.value->'price') is distinct from 'number'
      or jsonb_typeof(product.value->'name') is distinct from 'string'
      or char_length(coalesce(product.value->>'description', '')) > 180 then
      raise exception using errcode = 'PT400', message = 'invalid_menu_draft';
    end if;
    category_index := (product.value->>'category')::integer;
    price := (product.value->>'price')::numeric;
    if category_index not between 1 and cardinality(category_ids) or price not between 0 and 99999999 then
      raise exception using errcode = 'PT400', message = 'invalid_menu_draft';
    end if;
    insert into public.menu_items(business_id, category_id, name, description, price_amount, display_order, is_featured)
    values (p_business, category_ids[category_index], btrim(product.value->>'name'),
      nullif(btrim(product.value->>'description'), ''), price, product.ordinality - 1,
      coalesce(product.value->'featured' = 'true'::jsonb, false));
  end loop;
  update private.business_onboarding set menu_imported_at = now() where business_id = p_business;
end;
$$;

create function public.publish_paid_menu(p_business uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare onboarding private.business_onboarding%rowtype;
begin
  if not private.is_paid_menu_owner(p_business) then
    raise exception using errcode = 'PT403', message = 'paid_owner_required';
  end if;
  perform 1 from public.businesses where id = p_business and is_active for update;
  select * into strict onboarding from private.business_onboarding where business_id = p_business for update;
  perform 1 from private.business_ownership where business_id = p_business for share;
  if not private.is_paid_menu_owner(p_business) then
    raise exception using errcode = 'PT403', message = 'paid_owner_required';
  end if;
  if onboarding.published_at is not null then return; end if;
  if not exists (
    select 1 from public.menu_items i join public.menu_categories c
      on c.id = i.category_id and c.business_id = i.business_id
    where i.business_id = p_business and i.is_active and c.is_active
    for share of i, c
  ) then
    raise exception using errcode = 'PT400', message = 'active_menu_required';
  end if;
  update public.businesses set is_published = true where id = p_business and is_active;
  if not found then raise exception using errcode = 'PT400', message = 'draft_unavailable'; end if;
  update public.business_entitlements set loyalty_enabled = onboarding.requested_loyalty where business_id = p_business;
  update public.loyalty_settings set points_enabled = onboarding.requested_loyalty where business_id = p_business;
  update private.business_onboarding set published_at = now(), published_by = auth.uid() where business_id = p_business;
end;
$$;

revoke all on function private.is_paid_menu_owner(uuid),
  public.platform_activate_paid_business(text,text,text,boolean,uuid),
  public.paid_menu_status(uuid), public.import_paid_menu(uuid,jsonb), public.publish_paid_menu(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.platform_activate_paid_business(text,text,text,boolean,uuid),
  public.paid_menu_status(uuid), public.import_paid_menu(uuid,jsonb), public.publish_paid_menu(uuid)
  to authenticated;

notify pgrst, 'reload schema';
commit;
