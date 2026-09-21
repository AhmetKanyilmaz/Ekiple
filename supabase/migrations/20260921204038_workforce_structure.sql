create extension if not exists btree_gist with schema extensions;

create type public.employee_status as enum (
  'ACTIVE',
  'INACTIVE'
);

create type public.branch_assignment_type as enum (
  'PRIMARY',
  'SUPPORT'
);

alter table public.organization_memberships
add constraint organization_memberships_id_organization_unique
unique (id, organization_id);

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  name text not null,
  address text,
  description text,
  working_hours jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  deactivated_at timestamptz,
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  constraint branches_id_organization_unique unique (id, organization_id),
  constraint branches_name_length check (
    char_length(btrim(name)) between 2 and 120
  ),
  constraint branches_address_length check (
    address is null or char_length(address) <= 500
  ),
  constraint branches_description_length check (
    description is null or char_length(description) <= 1000
  ),
  constraint branches_working_hours_object check (
    jsonb_typeof(working_hours) = 'object'
  ),
  constraint branches_deactivation_state check (
    (is_active and deactivated_at is null)
    or (not is_active and deactivated_at is not null)
  )
);

create unique index branches_active_name_unique_idx
on public.branches (organization_id, lower(btrim(name)))
where is_active;

create index branches_organization_idx
on public.branches (organization_id);

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  membership_id uuid,
  full_name text not null,
  employee_number text not null,
  job_title text,
  employment_start_date date not null,
  status public.employee_status not null default 'ACTIVE',
  deactivated_at timestamptz,
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  constraint employees_id_organization_unique unique (id, organization_id),
  constraint employees_membership_unique unique (membership_id),
  constraint employees_membership_tenant_fkey foreign key (
    membership_id,
    organization_id
  ) references public.organization_memberships (id, organization_id) on delete restrict,
  constraint employees_full_name_length check (
    char_length(btrim(full_name)) between 2 and 160
  ),
  constraint employees_number_length check (
    char_length(btrim(employee_number)) between 1 and 50
  ),
  constraint employees_job_title_length check (
    job_title is null or char_length(job_title) <= 120
  ),
  constraint employees_deactivation_state check (
    (status = 'ACTIVE' and deactivated_at is null)
    or (status = 'INACTIVE' and deactivated_at is not null)
  )
);

create unique index employees_number_unique_idx
on public.employees (organization_id, lower(btrim(employee_number)));

create index employees_organization_status_idx
on public.employees (organization_id, status);

create table public.employee_private_details (
  employee_id uuid primary key,
  organization_id uuid not null,
  email text not null,
  phone text,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  constraint employee_private_details_employee_tenant_fkey foreign key (
    employee_id,
    organization_id
  ) references public.employees (id, organization_id) on delete restrict,
  constraint employee_private_details_email_length check (
    char_length(btrim(email)) between 3 and 320
  ),
  constraint employee_private_details_phone_length check (
    phone is null or char_length(btrim(phone)) between 7 and 30
  )
);

create unique index employee_private_details_email_unique_idx
on public.employee_private_details (organization_id, lower(btrim(email)));

create table public.employee_branch_assignments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  employee_id uuid not null,
  branch_id uuid not null,
  assignment_type public.branch_assignment_type not null,
  start_date date not null,
  end_date date,
  created_by uuid not null references auth.users (id) on delete restrict,
  ended_by uuid references auth.users (id) on delete restrict,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  constraint employee_branch_assignments_employee_tenant_fkey foreign key (
    employee_id,
    organization_id
  ) references public.employees (id, organization_id) on delete restrict,
  constraint employee_branch_assignments_branch_tenant_fkey foreign key (
    branch_id,
    organization_id
  ) references public.branches (id, organization_id) on delete restrict,
  constraint employee_branch_assignments_date_range check (
    end_date is null or end_date >= start_date
  ),
  constraint employee_branch_assignments_ended_by check (
    (end_date is null and ended_by is null)
    or end_date is not null
  ),
  constraint employee_branch_assignments_no_duplicate_overlap exclude using gist (
    organization_id with =,
    employee_id with =,
    branch_id with =,
    assignment_type with =,
    daterange(start_date, coalesce(end_date, 'infinity'::date), '[]') with &&
  ),
  constraint employee_branch_assignments_one_primary exclude using gist (
    organization_id with =,
    employee_id with =,
    daterange(start_date, coalesce(end_date, 'infinity'::date), '[]') with &&
  ) where (assignment_type = 'PRIMARY')
);

create index employee_branch_assignments_employee_idx
on public.employee_branch_assignments (organization_id, employee_id);

create index employee_branch_assignments_branch_idx
on public.employee_branch_assignments (organization_id, branch_id);

create table public.manager_branch_assignments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  manager_membership_id uuid not null,
  branch_id uuid not null,
  start_date date not null,
  end_date date,
  created_by uuid not null references auth.users (id) on delete restrict,
  ended_by uuid references auth.users (id) on delete restrict,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  constraint manager_branch_assignments_membership_tenant_fkey foreign key (
    manager_membership_id,
    organization_id
  ) references public.organization_memberships (id, organization_id) on delete restrict,
  constraint manager_branch_assignments_branch_tenant_fkey foreign key (
    branch_id,
    organization_id
  ) references public.branches (id, organization_id) on delete restrict,
  constraint manager_branch_assignments_date_range check (
    end_date is null or end_date >= start_date
  ),
  constraint manager_branch_assignments_ended_by check (
    (end_date is null and ended_by is null)
    or end_date is not null
  ),
  constraint manager_branch_assignments_no_overlap exclude using gist (
    organization_id with =,
    manager_membership_id with =,
    branch_id with =,
    daterange(start_date, coalesce(end_date, 'infinity'::date), '[]') with &&
  )
);

create index manager_branch_assignments_membership_idx
on public.manager_branch_assignments (organization_id, manager_membership_id);

create index manager_branch_assignments_branch_idx
on public.manager_branch_assignments (organization_id, branch_id);

create trigger branches_set_updated_at
before update on public.branches
for each row execute function private.set_updated_at();

create trigger employees_set_updated_at
before update on public.employees
for each row execute function private.set_updated_at();

create trigger employee_private_details_set_updated_at
before update on public.employee_private_details
for each row execute function private.set_updated_at();

create trigger employee_branch_assignments_set_updated_at
before update on public.employee_branch_assignments
for each row execute function private.set_updated_at();

create trigger manager_branch_assignments_set_updated_at
before update on public.manager_branch_assignments
for each row execute function private.set_updated_at();

create or replace function private.validate_manager_branch_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_role public.membership_role;
  target_status public.membership_status;
  target_user_id uuid;
begin
  if tg_op = 'UPDATE' then
    if new.organization_id is distinct from old.organization_id
      or new.manager_membership_id is distinct from old.manager_membership_id
      or new.branch_id is distinct from old.branch_id
      or new.start_date is distinct from old.start_date
      or new.created_by is distinct from old.created_by then
      raise exception using
        errcode = '23514',
        message = 'historical manager assignment fields are immutable';
    end if;

    return new;
  end if;

  select membership.role, membership.status, membership.user_id
  into target_role, target_status, target_user_id
  from public.organization_memberships membership
  where membership.id = new.manager_membership_id
    and membership.organization_id = new.organization_id;

  if target_role is distinct from 'MANAGER'
    or target_status is distinct from 'ACTIVE' then
    raise exception using
      errcode = '23514',
      message = 'manager membership must be active and have MANAGER role';
  end if;

  if (select auth.uid()) = target_user_id then
    raise exception using
      errcode = '42501',
      message = 'managers cannot assign branch access to themselves';
  end if;

  return new;
end;
$$;

revoke all on function private.validate_manager_branch_assignment() from public;

create trigger manager_branch_assignments_validate
before insert or update
on public.manager_branch_assignments
for each row execute function private.validate_manager_branch_assignment();

create or replace function private.organization_local_date(
  target_organization_id uuid
)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select timezone(organization.timezone, statement_timestamp())::date
  from public.organizations organization
  where organization.id = target_organization_id;
$$;

create or replace function private.has_manager_branch_scope(
  target_organization_id uuid,
  target_branch_id uuid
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
    join public.manager_branch_assignments assignment
      on assignment.manager_membership_id = membership.id
      and assignment.organization_id = membership.organization_id
    join public.organizations organization
      on organization.id = membership.organization_id
    where membership.user_id = (select auth.uid())
      and membership.organization_id = target_organization_id
      and membership.role = 'MANAGER'
      and membership.status = 'ACTIVE'
      and assignment.branch_id = target_branch_id
      and assignment.start_date <= private.organization_local_date(target_organization_id)
      and (
        assignment.end_date is null
        or assignment.end_date >= private.organization_local_date(target_organization_id)
      )
      and organization.is_active
  );
$$;

create or replace function private.is_employee_self(
  target_employee_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.employees employee
    join public.organization_memberships membership
      on membership.id = employee.membership_id
      and membership.organization_id = employee.organization_id
    where employee.id = target_employee_id
      and membership.user_id = (select auth.uid())
      and membership.status = 'ACTIVE'
  );
$$;

create or replace function private.is_employee_assigned_to_branch(
  target_organization_id uuid,
  target_branch_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.employees employee
    join public.organization_memberships membership
      on membership.id = employee.membership_id
      and membership.organization_id = employee.organization_id
    join public.employee_branch_assignments assignment
      on assignment.employee_id = employee.id
      and assignment.organization_id = employee.organization_id
    where membership.user_id = (select auth.uid())
      and membership.status = 'ACTIVE'
      and employee.organization_id = target_organization_id
      and assignment.branch_id = target_branch_id
      and assignment.start_date <= private.organization_local_date(target_organization_id)
      and (
        assignment.end_date is null
        or assignment.end_date >= private.organization_local_date(target_organization_id)
      )
  );
$$;

create or replace function private.manager_can_read_employee(
  target_organization_id uuid,
  target_employee_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.employee_branch_assignments employee_assignment
    where employee_assignment.organization_id = target_organization_id
      and employee_assignment.employee_id = target_employee_id
      and employee_assignment.start_date <= private.organization_local_date(target_organization_id)
      and (
        employee_assignment.end_date is null
        or employee_assignment.end_date >= private.organization_local_date(target_organization_id)
      )
      and private.has_manager_branch_scope(
        target_organization_id,
        employee_assignment.branch_id
      )
  );
$$;

create or replace function private.manager_can_manage_employee(
  target_organization_id uuid,
  target_employee_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.employee_branch_assignments employee_assignment
    where employee_assignment.organization_id = target_organization_id
      and employee_assignment.employee_id = target_employee_id
      and employee_assignment.assignment_type = 'PRIMARY'
      and employee_assignment.start_date <= private.organization_local_date(target_organization_id)
      and (
        employee_assignment.end_date is null
        or employee_assignment.end_date >= private.organization_local_date(target_organization_id)
      )
      and private.has_manager_branch_scope(
        target_organization_id,
        employee_assignment.branch_id
      )
  );
$$;

revoke all on function private.organization_local_date(uuid) from public;
revoke all on function private.has_manager_branch_scope(uuid, uuid) from public;
revoke all on function private.is_employee_self(uuid) from public;
revoke all on function private.is_employee_assigned_to_branch(uuid, uuid) from public;
revoke all on function private.manager_can_read_employee(uuid, uuid) from public;
revoke all on function private.manager_can_manage_employee(uuid, uuid) from public;

grant execute on function private.organization_local_date(uuid) to authenticated;
grant execute on function private.has_manager_branch_scope(uuid, uuid) to authenticated;
grant execute on function private.is_employee_self(uuid) to authenticated;
grant execute on function private.is_employee_assigned_to_branch(uuid, uuid) to authenticated;
grant execute on function private.manager_can_read_employee(uuid, uuid) to authenticated;
grant execute on function private.manager_can_manage_employee(uuid, uuid) to authenticated;

create or replace function private.write_workforce_audit_log()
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
  safe_before_state jsonb;
  safe_after_state jsonb;
begin
  target_organization_id := coalesce(new.organization_id, old.organization_id);
  target_resource_id := coalesce(
    nullif(to_jsonb(new) ->> 'id', '')::uuid,
    nullif(to_jsonb(old) ->> 'id', '')::uuid,
    nullif(to_jsonb(new) ->> 'employee_id', '')::uuid,
    nullif(to_jsonb(old) ->> 'employee_id', '')::uuid
  );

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

  if tg_table_name = 'branches' then
    safe_before_state := case when tg_op = 'INSERT' then null else
      jsonb_build_object('name', old.name, 'isActive', old.is_active) end;
    safe_after_state := case when tg_op = 'DELETE' then null else
      jsonb_build_object('name', new.name, 'isActive', new.is_active) end;
  elsif tg_table_name = 'employees' then
    safe_before_state := case when tg_op = 'INSERT' then null else
      jsonb_build_object('status', old.status, 'employeeNumber', old.employee_number) end;
    safe_after_state := case when tg_op = 'DELETE' then null else
      jsonb_build_object('status', new.status, 'employeeNumber', new.employee_number) end;
  elsif tg_table_name = 'employee_private_details' then
    safe_before_state := case when tg_op = 'INSERT' then null else
      jsonb_build_object('contactDetailsPresent', true) end;
    safe_after_state := case when tg_op = 'DELETE' then null else
      jsonb_build_object('contactDetailsPresent', true) end;
  else
    safe_before_state := case when tg_op = 'INSERT' then null else
      jsonb_build_object(
        'branchId', old.branch_id,
        'startDate', old.start_date,
        'endDate', old.end_date
      ) end;
    safe_after_state := case when tg_op = 'DELETE' then null else
      jsonb_build_object(
        'branchId', new.branch_id,
        'startDate', new.start_date,
        'endDate', new.end_date
      ) end;
  end if;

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
    safe_before_state,
    safe_after_state
  );

  return coalesce(new, old);
end;
$$;

revoke all on function private.write_workforce_audit_log() from public;

create trigger branches_write_audit_log
after insert or update on public.branches
for each row execute function private.write_workforce_audit_log();

create trigger employees_write_audit_log
after insert or update on public.employees
for each row execute function private.write_workforce_audit_log();

create trigger employee_private_details_write_audit_log
after insert or update on public.employee_private_details
for each row execute function private.write_workforce_audit_log();

create trigger employee_branch_assignments_write_audit_log
after insert or update on public.employee_branch_assignments
for each row execute function private.write_workforce_audit_log();

create trigger manager_branch_assignments_write_audit_log
after insert or update on public.manager_branch_assignments
for each row execute function private.write_workforce_audit_log();

create trigger branches_reject_delete
before delete on public.branches
for each row execute function private.reject_row_change();

create trigger employees_reject_delete
before delete on public.employees
for each row execute function private.reject_row_change();

create trigger employee_private_details_reject_delete
before delete on public.employee_private_details
for each row execute function private.reject_row_change();

create trigger employee_branch_assignments_reject_delete
before delete on public.employee_branch_assignments
for each row execute function private.reject_row_change();

create trigger manager_branch_assignments_reject_delete
before delete on public.manager_branch_assignments
for each row execute function private.reject_row_change();

alter table public.branches enable row level security;
alter table public.employees enable row level security;
alter table public.employee_private_details enable row level security;
alter table public.employee_branch_assignments enable row level security;
alter table public.manager_branch_assignments enable row level security;

create policy branches_select_authorized
on public.branches
for select
to authenticated
using (
  (select private.is_organization_owner(organization_id))
  or (select private.has_manager_branch_scope(organization_id, id))
  or (select private.is_employee_assigned_to_branch(organization_id, id))
);

create policy branches_insert_owner
on public.branches
for insert
to authenticated
with check (
  (select private.is_organization_owner(organization_id))
  and created_by = (select auth.uid())
);

create policy branches_update_owner
on public.branches
for update
to authenticated
using ((select private.is_organization_owner(organization_id)))
with check ((select private.is_organization_owner(organization_id)));

create policy employees_select_authorized
on public.employees
for select
to authenticated
using (
  (select private.is_organization_owner(organization_id))
  or (select private.is_employee_self(id))
  or (select private.manager_can_read_employee(organization_id, id))
);

create policy employee_private_details_select_authorized
on public.employee_private_details
for select
to authenticated
using (
  (select private.is_organization_owner(organization_id))
  or (select private.is_employee_self(employee_id))
  or (select private.manager_can_manage_employee(organization_id, employee_id))
);

create policy employee_branch_assignments_select_authorized
on public.employee_branch_assignments
for select
to authenticated
using (
  (select private.is_organization_owner(organization_id))
  or (select private.is_employee_self(employee_id))
  or (select private.has_manager_branch_scope(organization_id, branch_id))
);

create policy manager_branch_assignments_select_authorized
on public.manager_branch_assignments
for select
to authenticated
using (
  (select private.is_organization_owner(organization_id))
  or manager_membership_id in (
    select membership.id
    from public.organization_memberships membership
    where membership.user_id = (select auth.uid())
      and membership.status = 'ACTIVE'
  )
);

create policy manager_branch_assignments_insert_owner
on public.manager_branch_assignments
for insert
to authenticated
with check (
  (select private.is_organization_owner(organization_id))
  and created_by = (select auth.uid())
);

create policy manager_branch_assignments_update_owner
on public.manager_branch_assignments
for update
to authenticated
using ((select private.is_organization_owner(organization_id)))
with check (
  (select private.is_organization_owner(organization_id))
  and (ended_by is null or ended_by = (select auth.uid()))
);

revoke all on table public.branches from anon, authenticated;
revoke all on table public.employees from anon, authenticated;
revoke all on table public.employee_private_details from anon, authenticated;
revoke all on table public.employee_branch_assignments from anon, authenticated;
revoke all on table public.manager_branch_assignments from anon, authenticated;

grant select on table public.branches to authenticated;
grant insert (
  organization_id,
  name,
  address,
  description,
  working_hours,
  is_active,
  deactivated_at,
  created_by
) on public.branches to authenticated;
grant update (
  name,
  address,
  description,
  working_hours,
  is_active,
  deactivated_at
) on public.branches to authenticated;

grant select on table public.employees to authenticated;
grant select on table public.employee_private_details to authenticated;
grant select on table public.employee_branch_assignments to authenticated;
grant select on table public.manager_branch_assignments to authenticated;
grant insert (
  organization_id,
  manager_membership_id,
  branch_id,
  start_date,
  end_date,
  created_by,
  ended_by
) on public.manager_branch_assignments to authenticated;
grant update (end_date, ended_by)
on public.manager_branch_assignments to authenticated;
