-- Keep the PL/pgSQL owner id distinct from the membership column name.
create or replace function private.complete_initial_owner(
  p_digest bytea,
  p_user_id uuid,
  p_organization_name text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  token_record private.installation_tokens%rowtype;
  v_organization_id uuid;
  confirmed_at timestamptz;
  normalized_name text := pg_catalog.btrim(p_organization_name);
  now_at timestamptz := statement_timestamp();
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('ekiple.installation.bootstrap', 0)
  );

  if p_user_id is null or p_organization_name is null then
    raise exception using errcode = '22023', message = 'invalid installation owner details';
  end if;

  select token.*
  into token_record
  from private.installation_tokens token
  where token.token_digest = p_digest
  for update;

  if not found
    or token_record.consumed_at is not null
    or token_record.revoked_at is not null
    or token_record.expires_at <= now_at
  then
    raise exception using errcode = 'P0001', message = 'installation token is invalid or expired';
  end if;

  select auth_user.email_confirmed_at
  into confirmed_at
  from auth.users auth_user
  where auth_user.id = p_user_id
  for update;

  if not found or confirmed_at is null then
    raise exception using errcode = 'P0001', message = 'installation owner could not be verified';
  end if;

  if token_record.purpose = 'initial' then
    if exists (select 1 from public.organizations) then
      raise exception using errcode = 'P0001', message = 'installation already has an organization';
    end if;
    if pg_catalog.char_length(normalized_name) < 2 or pg_catalog.char_length(normalized_name) > 120 then
      raise exception using errcode = '23514', message = 'invalid organization name';
    end if;

    insert into public.organizations (name, created_by)
    values (normalized_name, p_user_id)
    returning id into v_organization_id;
  else
    if (select pg_catalog.count(*) from public.organizations) <> 1 then
      raise exception using errcode = 'P0001', message = 'installation token is invalid or expired';
    end if;
    select organization.id
    into v_organization_id
    from public.organizations organization
    order by organization.created_at, organization.id
    limit 1
    for update;
    if exists (
      select 1
      from public.organization_memberships membership
      where membership.user_id = p_user_id
        and membership.status = 'ACTIVE'
        and membership.organization_id <> v_organization_id
    ) then
      raise exception using errcode = 'P0001', message = 'installation owner could not be verified';
    end if;
  end if;

  insert into public.organization_memberships (
    organization_id,
    user_id,
    role,
    status,
    activated_at,
    deactivated_at
  ) values (
    v_organization_id,
    p_user_id,
    'OWNER',
    'ACTIVE',
    now_at,
    null
  )
  on conflict (user_id, organization_id) do update
  set role = 'OWNER',
      status = 'ACTIVE',
      activated_at = now_at,
      deactivated_at = null,
      updated_at = now_at;

  update private.installation_tokens
  set consumed_at = now_at
  where token_id = token_record.token_id;

  insert into private.installation_token_events (token_id, purpose, event_type)
  values (token_record.token_id, token_record.purpose, 'consumed');

  return v_organization_id;
end;
$$;

revoke all on function private.complete_initial_owner(bytea, uuid, text) from public, anon, authenticated;
grant execute on function private.complete_initial_owner(bytea, uuid, text) to service_role;
