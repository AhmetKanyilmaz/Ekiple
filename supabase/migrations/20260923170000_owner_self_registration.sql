create or replace function public.create_owner_organization(p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  confirmed_at timestamptz;
  normalized_name text := btrim(p_name);
  organization_id uuid;
begin
  if current_user_id is null then
    raise exception using errcode = '42501', message = 'authentication required';
  end if;

  if char_length(normalized_name) < 2 or char_length(normalized_name) > 120 then
    raise exception using errcode = '23514', message = 'invalid organization name';
  end if;

  select user_record.email_confirmed_at
  into confirmed_at
  from auth.users user_record
  where user_record.id = current_user_id
  for update;

  if not found or confirmed_at is null then
    raise exception using errcode = '42501', message = 'email confirmation required';
  end if;

  if exists (
    select 1
    from public.organization_memberships membership
    where membership.user_id = current_user_id
      and membership.status in ('INVITED', 'ACTIVE')
  ) then
    raise exception using errcode = '23505', message = 'user already has an organization membership';
  end if;

  insert into public.organizations (name, created_by)
  values (normalized_name, current_user_id)
  returning id into organization_id;

  insert into public.organization_memberships (
    organization_id,
    user_id,
    role,
    status,
    activated_at
  ) values (
    organization_id,
    current_user_id,
    'OWNER',
    'ACTIVE',
    statement_timestamp()
  );

  return organization_id;
end;
$$;

revoke all on function public.create_owner_organization(text) from public;
grant execute on function public.create_owner_organization(text) to authenticated;
