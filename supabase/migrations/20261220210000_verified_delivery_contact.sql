begin;

create function private.validate_delivery_contact()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  phone_digits text := pg_catalog.regexp_replace(new.phone, '[^0-9]', '', 'g');
begin
  if not exists (
    select 1
    from auth.users u
    where u.id = new.customer_id
      and u.email_confirmed_at is not null
      and u.email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
  ) then
    raise exception using errcode = 'PT403', message = 'delivery_verified_email_required';
  end if;

  if new.phone !~ '^[+]?[0-9 ()-]+$'
    or char_length(phone_digits) not between 8 and 15
    or phone_digits ~ '^([0-9])\1+$'
  then
    raise exception using errcode = 'PT400', message = 'delivery_invalid_phone';
  end if;
  return new;
end;
$$;

revoke all on function private.validate_delivery_contact() from public, anon, authenticated, service_role;
create trigger validate_delivery_contact
  before insert on private.delivery_orders
  for each row execute function private.validate_delivery_contact();

commit;
