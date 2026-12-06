begin;

-- Evita registrar múltiples cuentas usando alias de un mismo Gmail (puntos, +alias o @googlemail.com),
-- manteniendo la tabla en el esquema private sin exponer emails en public.profiles.
create or replace function private.canonical_email(p_email text)
returns text
language plpgsql
immutable
security invoker
set search_path = ''
as $$
declare
  cleaned text;
  at_pos integer;
  local_part text;
  domain_part text;
  plus_pos integer;
begin
  if p_email is null then
    return null;
  end if;
  cleaned := lower(btrim(p_email));
  at_pos := position('@' in cleaned);
  if at_pos <= 1 then
    return cleaned;
  end if;
  local_part := substring(cleaned from 1 for at_pos - 1);
  domain_part := substring(cleaned from at_pos + 1);
  if domain_part in ('gmail.com', 'googlemail.com') then
    plus_pos := position('+' in local_part);
    if plus_pos > 0 then
      local_part := substring(local_part from 1 for plus_pos - 1);
    end if;
    local_part := replace(local_part, '.', '');
    domain_part := 'gmail.com';
  end if;
  return local_part || '@' || domain_part;
end;
$$;

revoke all on function private.canonical_email(text)
  from public, anon, authenticated, service_role, supabase_auth_admin;

create table if not exists private.auth_canonical_emails (
  canonical_email text primary key,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table private.auth_canonical_emails enable row level security;
revoke all on private.auth_canonical_emails from public, anon, authenticated, service_role, supabase_auth_admin;

insert into private.auth_canonical_emails (canonical_email, user_id)
select private.canonical_email(u.email), u.id
from auth.users u
where u.email is not null
order by u.created_at asc
on conflict (canonical_email) do nothing;

create or replace function private.create_profile_for_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  canon text := private.canonical_email(new.email);
begin
  if canon is not null then
    insert into private.auth_canonical_emails (canonical_email, user_id)
    values (canon, new.id);
  end if;
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

alter function private.create_profile_for_auth_user() owner to postgres;
revoke all on function private.create_profile_for_auth_user()
  from public, anon, authenticated, service_role, supabase_auth_admin;

commit;
