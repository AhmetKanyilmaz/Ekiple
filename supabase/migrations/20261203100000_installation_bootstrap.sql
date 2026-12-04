create table private.installation_tokens (
  token_id uuid primary key default gen_random_uuid(),
  token_digest bytea not null unique,
  purpose text not null,
  created_at timestamptz not null default statement_timestamp(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  revoked_at timestamptz,
  constraint installation_tokens_digest_size check (octet_length(token_digest) = 32),
  constraint installation_tokens_purpose check (purpose in ('initial', 'recovery')),
  constraint installation_tokens_expiry check (expires_at > created_at),
  constraint installation_tokens_terminal_state check (
    consumed_at is null or revoked_at is null
  )
);

create unique index installation_tokens_one_active_per_purpose_idx
on private.installation_tokens (purpose)
where consumed_at is null and revoked_at is null;

create table private.installation_token_events (
  event_id bigint generated always as identity primary key,
  token_id uuid not null references private.installation_tokens(token_id),
  purpose text not null,
  event_type text not null check (event_type in ('issued', 'consumed', 'revoked')),
  occurred_at timestamptz not null default statement_timestamp()
);

alter table private.installation_tokens enable row level security;
alter table private.installation_token_events enable row level security;

revoke all on table private.installation_tokens from public, anon, authenticated;
revoke all on table private.installation_token_events from public, anon, authenticated;
grant usage on schema private to service_role;
grant select, insert, update on table private.installation_tokens to service_role;
grant select, insert on table private.installation_token_events to service_role;
grant usage, select on sequence private.installation_token_events_event_id_seq to service_role;

create or replace function private.issue_installation_token(
  p_digest bytea,
  p_purpose text,
  p_expires_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_token_id uuid;
  now_at timestamptz := statement_timestamp();
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('ekiple.installation.bootstrap', 0)
  );

  if p_digest is null or pg_catalog.octet_length(p_digest) <> 32 then
    raise exception using errcode = '22023', message = 'invalid installation token digest';
  end if;
  if p_purpose is null or p_purpose not in ('initial', 'recovery') then
    raise exception using errcode = '22023', message = 'invalid installation token purpose';
  end if;
  if p_expires_at is null or p_expires_at <= now_at or p_expires_at > now_at + interval '24 hours' then
    raise exception using errcode = '22023', message = 'invalid installation token expiry';
  end if;

  if p_purpose = 'initial' then
    if exists (select 1 from public.organizations) then
      raise exception using errcode = 'P0001', message = 'installation already has an organization';
    end if;
    update private.installation_tokens
    set revoked_at = now_at
    where purpose = 'initial'
      and consumed_at is null
      and revoked_at is null
      and expires_at <= now_at;
    if exists (
      select 1
      from private.installation_tokens
      where purpose = 'initial'
        and consumed_at is null
        and revoked_at is null
        and expires_at > now_at
    ) then
      raise exception using errcode = 'P0001', message = 'an initial installation token is already active';
    end if;
  else
    if (select pg_catalog.count(*) from public.organizations) <> 1 then
      raise exception using errcode = 'P0001', message = 'installation organization is unavailable';
    end if;
    update private.installation_tokens
    set revoked_at = now_at
    where purpose = 'recovery'
      and consumed_at is null
      and revoked_at is null;
  end if;

  insert into private.installation_tokens (token_digest, purpose, expires_at)
  values (p_digest, p_purpose, p_expires_at)
  returning token_id into new_token_id;

  insert into private.installation_token_events (token_id, purpose, event_type)
  values (new_token_id, p_purpose, 'issued');

  return new_token_id;
end;
$$;

create or replace function private.validate_installation_token(p_digest bytea)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  token_purpose text;
begin
  if p_digest is null or pg_catalog.octet_length(p_digest) <> 32 then
    raise exception using errcode = 'P0001', message = 'installation token is invalid or expired';
  end if;

  select token.purpose
  into token_purpose
  from private.installation_tokens token
  where token.token_digest = p_digest
    and token.consumed_at is null
    and token.revoked_at is null
    and token.expires_at > statement_timestamp();

  if token_purpose is null then
    raise exception using errcode = 'P0001', message = 'installation token is invalid or expired';
  end if;

  if (token_purpose = 'initial' and exists (select 1 from public.organizations))
    or (token_purpose = 'recovery' and (select pg_catalog.count(*) from public.organizations) <> 1)
  then
    raise exception using errcode = 'P0001', message = 'installation token is invalid or expired';
  end if;

  return token_purpose;
end;
$$;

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
    v_organization_id,
    user_id,
    role,
    status,
    activated_at,
    deactivated_at
  ) values (
    organization_id,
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

revoke all on function private.issue_installation_token(bytea, text, timestamptz) from public, anon, authenticated;
revoke all on function private.validate_installation_token(bytea) from public, anon, authenticated;
revoke all on function private.complete_initial_owner(bytea, uuid, text) from public, anon, authenticated;
grant execute on function private.issue_installation_token(bytea, text, timestamptz) to service_role;
grant execute on function private.validate_installation_token(bytea) to service_role;
grant execute on function private.complete_initial_owner(bytea, uuid, text) to service_role;

revoke all on function public.create_owner_organization(text) from public, anon, authenticated, service_role;
