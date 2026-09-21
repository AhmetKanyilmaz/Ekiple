create schema if not exists private;

revoke all on schema private from public;

create type public.membership_role as enum (
  'OWNER',
  'MANAGER',
  'EMPLOYEE'
);

create type public.membership_status as enum (
  'INVITED',
  'ACTIVE',
  'INACTIVE'
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  constraint profiles_display_name_length check (
    display_name is null
    or char_length(btrim(display_name)) between 2 and 120
  )
);

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  timezone text not null default 'Europe/Istanbul',
  settings jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_by uuid references auth.users (id) on delete restrict,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  constraint organizations_name_length check (
    char_length(btrim(name)) between 2 and 120
  ),
  constraint organizations_timezone_v1 check (
    timezone = 'Europe/Istanbul'
  ),
  constraint organizations_settings_object check (
    jsonb_typeof(settings) = 'object'
  )
);

create table public.organization_memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  user_id uuid not null references auth.users (id) on delete restrict,
  role public.membership_role not null,
  status public.membership_status not null default 'INVITED',
  created_at timestamptz not null default statement_timestamp(),
  activated_at timestamptz,
  deactivated_at timestamptz,
  updated_at timestamptz not null default statement_timestamp(),
  constraint organization_memberships_user_organization_unique unique (
    user_id,
    organization_id
  ),
  constraint organization_memberships_status_timestamps check (
    (
      status = 'INVITED'
      and activated_at is null
      and deactivated_at is null
    )
    or (
      status = 'ACTIVE'
      and activated_at is not null
      and deactivated_at is null
    )
    or (
      status = 'INACTIVE'
      and deactivated_at is not null
    )
  )
);

create unique index organization_memberships_one_active_per_user_idx
on public.organization_memberships (user_id)
where status = 'ACTIVE';

create index organization_memberships_organization_idx
on public.organization_memberships (organization_id);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  actor_user_id uuid references auth.users (id) on delete set null,
  actor_type text not null default 'USER',
  action text not null,
  resource_type text not null,
  resource_id uuid,
  request_id text not null,
  before_state jsonb,
  after_state jsonb,
  created_at timestamptz not null default statement_timestamp(),
  constraint audit_logs_actor_type check (actor_type in ('USER', 'SYSTEM')),
  constraint audit_logs_action_length check (char_length(action) between 3 and 100),
  constraint audit_logs_resource_type_length check (
    char_length(resource_type) between 2 and 100
  ),
  constraint audit_logs_request_id_length check (
    char_length(request_id) between 1 and 200
  ),
  constraint audit_logs_before_state_object check (
    before_state is null
    or jsonb_typeof(before_state) = 'object'
  ),
  constraint audit_logs_after_state_object check (
    after_state is null
    or jsonb_typeof(after_state) = 'object'
  )
);

create index audit_logs_organization_created_at_idx
on public.audit_logs (organization_id, created_at desc);

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = statement_timestamp();
  return new;
end;
$$;

revoke all on function private.set_updated_at() from public;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function private.set_updated_at();

create trigger organizations_set_updated_at
before update on public.organizations
for each row execute function private.set_updated_at();

create trigger organization_memberships_set_updated_at
before update on public.organization_memberships
for each row execute function private.set_updated_at();

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    nullif(btrim(new.raw_user_meta_data ->> 'display_name'), '')
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke all on function private.handle_new_user() from public;

create trigger auth_user_created_profile
after insert on auth.users
for each row execute function private.handle_new_user();

create or replace function private.has_active_membership(
  target_organization_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_memberships membership
    join public.organizations organization
      on organization.id = membership.organization_id
    where membership.organization_id = target_organization_id
      and membership.user_id = (select auth.uid())
      and membership.status = 'ACTIVE'
      and organization.is_active
  );
$$;

create or replace function private.is_organization_owner(
  target_organization_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_memberships membership
    join public.organizations organization
      on organization.id = membership.organization_id
    where membership.organization_id = target_organization_id
      and membership.user_id = (select auth.uid())
      and membership.role = 'OWNER'
      and membership.status = 'ACTIVE'
      and organization.is_active
  );
$$;

revoke all on function private.has_active_membership(uuid) from public;
revoke all on function private.is_organization_owner(uuid) from public;
grant usage on schema private to authenticated;
grant execute on function private.has_active_membership(uuid) to authenticated;
grant execute on function private.is_organization_owner(uuid) to authenticated;

create or replace function private.write_tenant_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_organization_id uuid;
  target_resource_id uuid;
  request_headers jsonb;
  target_request_id text;
begin
  if tg_table_name = 'organizations' then
    target_organization_id := coalesce(new.id, old.id);
    target_resource_id := target_organization_id;
  else
    target_organization_id := coalesce(new.organization_id, old.organization_id);
    target_resource_id := coalesce(new.id, old.id);
  end if;

  begin
    request_headers := nullif(current_setting('request.headers', true), '')::jsonb;
  exception
    when others then
      request_headers := null;
  end;

  target_request_id := coalesce(
    request_headers ->> 'x-request-id',
    gen_random_uuid()::text
  );

  insert into public.audit_logs (
    organization_id,
    actor_user_id,
    actor_type,
    action,
    resource_type,
    resource_id,
    request_id,
    before_state,
    after_state
  )
  values (
    target_organization_id,
    (select auth.uid()),
    case when (select auth.uid()) is null then 'SYSTEM' else 'USER' end,
    upper(tg_table_name || '_' || tg_op),
    tg_table_name,
    target_resource_id,
    target_request_id,
    case when tg_op = 'INSERT' then null else to_jsonb(old) end,
    case when tg_op = 'DELETE' then null else to_jsonb(new) end
  );

  return coalesce(new, old);
end;
$$;

revoke all on function private.write_tenant_audit_log() from public;

create trigger organizations_write_audit_log
after insert or update on public.organizations
for each row execute function private.write_tenant_audit_log();

create trigger organization_memberships_write_audit_log
after insert or update on public.organization_memberships
for each row execute function private.write_tenant_audit_log();

create or replace function private.reject_row_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception using
    errcode = 'P0001',
    message = format('%I records cannot be deleted or changed by this operation', tg_table_name);
end;
$$;

revoke all on function private.reject_row_change() from public;

create trigger organizations_reject_delete
before delete on public.organizations
for each row execute function private.reject_row_change();

create trigger organization_memberships_reject_delete
before delete on public.organization_memberships
for each row execute function private.reject_row_change();

create trigger audit_logs_reject_change
before update or delete on public.audit_logs
for each row execute function private.reject_row_change();

alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_memberships enable row level security;
alter table public.audit_logs enable row level security;

create policy profiles_select_self
on public.profiles
for select
to authenticated
using ((select auth.uid()) is not null and id = (select auth.uid()));

create policy profiles_update_self
on public.profiles
for update
to authenticated
using ((select auth.uid()) is not null and id = (select auth.uid()))
with check ((select auth.uid()) is not null and id = (select auth.uid()));

create policy organizations_select_active_member
on public.organizations
for select
to authenticated
using ((select private.has_active_membership(id)));

create policy organizations_update_owner
on public.organizations
for update
to authenticated
using ((select private.is_organization_owner(id)))
with check ((select private.is_organization_owner(id)));

create policy organization_memberships_select_self_or_owner
on public.organization_memberships
for select
to authenticated
using (
  user_id = (select auth.uid())
  or (select private.is_organization_owner(organization_id))
);

create policy audit_logs_select_owner
on public.audit_logs
for select
to authenticated
using ((select private.is_organization_owner(organization_id)));

revoke all on table public.profiles from anon, authenticated;
revoke all on table public.organizations from anon, authenticated;
revoke all on table public.organization_memberships from anon, authenticated;
revoke all on table public.audit_logs from anon, authenticated;

grant select on table public.profiles to authenticated;
grant update (display_name) on table public.profiles to authenticated;
grant select on table public.organizations to authenticated;
grant update (name, timezone, settings) on table public.organizations to authenticated;
grant select on table public.organization_memberships to authenticated;
grant select on table public.audit_logs to authenticated;
