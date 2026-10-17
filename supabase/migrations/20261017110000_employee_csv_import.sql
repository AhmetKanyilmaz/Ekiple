create table public.employee_import_batches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  content_hash text not null,
  total_rows integer not null,
  imported_employees integer not null,
  imported_assignments integer not null,
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default statement_timestamp(),
  constraint employee_import_batches_id_organization_unique unique (id, organization_id),
  constraint employee_import_batches_hash_format check (content_hash ~ '^[a-f0-9]{64}$'),
  constraint employee_import_batches_counts check (
    total_rows between 1 and 500
    and imported_employees = total_rows
    and imported_assignments = total_rows
  ),
  constraint employee_import_batches_hash_unique unique (organization_id, content_hash)
);

create table public.employee_import_rows (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  batch_id uuid not null,
  row_number integer not null,
  branch_id uuid not null,
  employee_id uuid not null,
  assignment_id uuid not null,
  employee_number text not null,
  assignment_type public.branch_assignment_type not null,
  assignment_start_date date not null,
  created_at timestamptz not null default statement_timestamp(),
  constraint employee_import_rows_batch_fkey foreign key (batch_id, organization_id)
    references public.employee_import_batches (id, organization_id) on delete restrict,
  constraint employee_import_rows_branch_fkey foreign key (branch_id, organization_id)
    references public.branches (id, organization_id) on delete restrict,
  constraint employee_import_rows_employee_fkey foreign key (employee_id, organization_id)
    references public.employees (id, organization_id) on delete restrict,
  constraint employee_import_rows_assignment_fkey foreign key (assignment_id)
    references public.employee_branch_assignments (id) on delete restrict,
  constraint employee_import_rows_source_unique unique (batch_id, row_number),
  constraint employee_import_rows_number_length check (
    char_length(btrim(employee_number)) between 1 and 50
  ),
  constraint employee_import_rows_row_number check (row_number >= 2)
);

create index employee_import_batches_organization_created_idx
on public.employee_import_batches (organization_id, created_at desc);

create index employee_import_rows_batch_idx
on public.employee_import_rows (batch_id, row_number);

create index employee_import_rows_branch_idx
on public.employee_import_rows (organization_id, branch_id, created_at desc);

create or replace function private.reject_employee_import_history_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception using errcode = 'P0001', message = 'employee import history is immutable';
end;
$$;

revoke all on function private.reject_employee_import_history_mutation() from public;

create trigger employee_import_batches_reject_mutation
before update or delete on public.employee_import_batches
for each row execute function private.reject_employee_import_history_mutation();

create trigger employee_import_rows_reject_mutation
before update or delete on public.employee_import_rows
for each row execute function private.reject_employee_import_history_mutation();

alter table public.employee_import_batches enable row level security;
alter table public.employee_import_rows enable row level security;

create policy employee_import_batches_select_authorized
on public.employee_import_batches
for select
to authenticated
using (
  private.is_organization_owner(organization_id)
  or exists (
    select 1
    from public.organization_memberships membership
    where membership.organization_id = employee_import_batches.organization_id
      and membership.user_id = (select auth.uid())
      and membership.role = 'MANAGER'
      and membership.status = 'ACTIVE'
  )
);

create policy employee_import_rows_select_authorized
on public.employee_import_rows
for select
to authenticated
using (
  private.is_organization_owner(organization_id)
  or private.has_manager_branch_scope(organization_id, branch_id)
);

revoke all on table public.employee_import_batches from anon, authenticated;
revoke all on table public.employee_import_rows from anon, authenticated;
grant select on table public.employee_import_batches to authenticated;
grant select on table public.employee_import_rows to authenticated;

create or replace function private.normalize_employee_import_name(p_value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select lower(
    replace(
      replace(btrim(p_value), chr(304), 'i'),
      'I', chr(305)
    )
  );
$$;

revoke all on function private.normalize_employee_import_name(text) from public;

create or replace function public.preview_employee_import(p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_organization_id uuid;
  target_role public.membership_role;
  target_branch_id uuid;
  target_branch_active boolean;
  target_branch_count bigint;
  target_row jsonb;
  target_row_number integer;
  target_employee_number text;
  target_email text;
  target_branch_name text;
  issues jsonb := '[]'::jsonb;
begin
  select membership.organization_id, membership.role
  into target_organization_id, target_role
  from public.organization_memberships membership
  join public.organizations organization on organization.id = membership.organization_id
  where membership.user_id = (select auth.uid())
    and membership.status = 'ACTIVE'
    and membership.role in ('OWNER', 'MANAGER')
    and organization.is_active;

  if target_organization_id is null then
    raise exception using errcode = '42501', message = 'employee import is owner or manager only';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array'
    or jsonb_array_length(p_rows) < 1
    or jsonb_array_length(p_rows) > 500 then
    raise exception using errcode = '22023', message = 'employee import must contain 1 to 500 rows';
  end if;

  for target_row in select value from jsonb_array_elements(p_rows)
  loop
    begin
      target_row_number := (target_row ->> 'rowNumber')::integer;
      target_employee_number := btrim(target_row ->> 'employeeNumber');
      target_email := nullif(lower(btrim(target_row ->> 'email')), '');
      target_branch_name := btrim(target_row ->> 'branchName');
    exception when others then
      raise exception using errcode = '22023', message = 'IMPORT_INVALID_ROW';
    end;

    if target_row_number < 2
      or char_length(target_employee_number) not between 1 and 50
      or char_length(target_branch_name) not between 2 and 120 then
      raise exception using errcode = '22023', message = 'IMPORT_INVALID_ROW';
    end if;

    select count(*), (array_agg(branch.id order by branch.id))[1], bool_and(branch.is_active)
    into target_branch_count, target_branch_id, target_branch_active
    from public.branches branch
    where branch.organization_id = target_organization_id
      and private.normalize_employee_import_name(branch.name)
        = private.normalize_employee_import_name(target_branch_name);

    if target_branch_count = 0 then
      issues := issues || jsonb_build_array(jsonb_build_object(
        'rowNumber', target_row_number,
        'field', 'branch_name',
        'code', 'BRANCH_NOT_FOUND'
      ));
    elsif target_branch_count > 1 then
      issues := issues || jsonb_build_array(jsonb_build_object(
        'rowNumber', target_row_number,
        'field', 'branch_name',
        'code', 'BRANCH_AMBIGUOUS'
      ));
    elsif not target_branch_active then
      issues := issues || jsonb_build_array(jsonb_build_object(
        'rowNumber', target_row_number,
        'field', 'branch_name',
        'code', 'BRANCH_INACTIVE'
      ));
    elsif target_role = 'MANAGER'
      and not private.has_manager_branch_scope(target_organization_id, target_branch_id) then
      issues := issues || jsonb_build_array(jsonb_build_object(
        'rowNumber', target_row_number,
        'field', 'branch_name',
        'code', 'BRANCH_FORBIDDEN'
      ));
    end if;

    if exists (
      select 1 from public.employees employee
      where employee.organization_id = target_organization_id
        and lower(btrim(employee.employee_number)) = lower(target_employee_number)
    ) then
      issues := issues || jsonb_build_array(jsonb_build_object(
        'rowNumber', target_row_number,
        'field', 'employee_number',
        'code', 'EMPLOYEE_NUMBER_EXISTS'
      ));
    end if;
    if target_email is not null and exists (
      select 1 from public.employee_private_details details
      where details.organization_id = target_organization_id
        and lower(btrim(details.email)) = target_email
    ) then
      issues := issues || jsonb_build_array(jsonb_build_object(
        'rowNumber', target_row_number,
        'field', 'email',
        'code', 'EMAIL_EXISTS'
      ));
    end if;
  end loop;

  return issues;
end;
$$;

revoke all on function public.preview_employee_import(jsonb) from public;
grant execute on function public.preview_employee_import(jsonb) to authenticated;

create or replace function public.commit_employee_import(
  p_content_hash text,
  p_rows jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_organization_id uuid;
  target_role public.membership_role;
  target_batch_id uuid;
  target_branch_id uuid;
  target_branch_active boolean;
  target_branch_count bigint;
  target_employee_id uuid;
  target_assignment_id uuid;
  target_row jsonb;
  target_row_number integer;
  target_employee_number text;
  target_full_name text;
  target_email text;
  target_job_title text;
  target_branch_name text;
  target_assignment_type public.branch_assignment_type;
  target_assignment_start_date date;
  seen_employee_numbers text[] := '{}'::text[];
  seen_emails text[] := '{}'::text[];
  request_headers jsonb;
  target_request_id text;
begin
  select membership.organization_id, membership.role
  into target_organization_id, target_role
  from public.organization_memberships membership
  join public.organizations organization on organization.id = membership.organization_id
  where membership.user_id = (select auth.uid())
    and membership.status = 'ACTIVE'
    and membership.role in ('OWNER', 'MANAGER')
    and organization.is_active;

  if target_organization_id is null then
    raise exception using errcode = '42501', message = 'employee import is owner or manager only';
  end if;
  if p_content_hash is null or p_content_hash !~ '^[a-f0-9]{64}$' then
    raise exception using errcode = '22023', message = 'invalid employee import content hash';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array'
    or jsonb_array_length(p_rows) < 1
    or jsonb_array_length(p_rows) > 500 then
    raise exception using errcode = '22023', message = 'employee import must contain 1 to 500 rows';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      'employee-import:' || target_organization_id::text || ':' || p_content_hash,
      0
    )
  );
  select batch.id into target_batch_id
  from public.employee_import_batches batch
  where batch.organization_id = target_organization_id
    and batch.content_hash = p_content_hash;
  if target_batch_id is not null then
    return target_batch_id;
  end if;

  for target_row in select value from jsonb_array_elements(p_rows)
  loop
    if jsonb_typeof(target_row) is distinct from 'object'
      or target_row - array[
        'rowNumber', 'employeeNumber', 'fullName', 'email', 'jobTitle',
        'branchName', 'assignmentType', 'assignmentStartDate'
      ]::text[] <> '{}'::jsonb then
      raise exception using errcode = '22023', message = 'invalid employee import row shape';
    end if;

    begin
      target_row_number := (target_row ->> 'rowNumber')::integer;
      target_employee_number := btrim(target_row ->> 'employeeNumber');
      target_full_name := btrim(target_row ->> 'fullName');
      target_email := nullif(lower(btrim(target_row ->> 'email')), '');
      target_job_title := nullif(btrim(target_row ->> 'jobTitle'), '');
      target_branch_name := btrim(target_row ->> 'branchName');
      target_assignment_type := (target_row ->> 'assignmentType')::public.branch_assignment_type;
      target_assignment_start_date := (target_row ->> 'assignmentStartDate')::date;
    exception when others then
      raise exception using errcode = '22023', message = 'IMPORT_INVALID_ROW';
    end;

    if target_row_number < 2
      or char_length(target_employee_number) not between 1 and 50
      or char_length(target_full_name) not between 2 and 160
      or target_email is not null and (
        char_length(target_email) > 320
        or target_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
      )
      or target_job_title is not null and char_length(target_job_title) > 120
      or char_length(target_branch_name) not between 2 and 120 then
      raise exception using errcode = '22023', message = 'IMPORT_INVALID_ROW:' || target_row_number::text;
    end if;

    if lower(target_employee_number) = any(seen_employee_numbers) then
      raise exception using errcode = '23505', message = 'IMPORT_DUPLICATE_EMPLOYEE_NUMBER:' || target_row_number::text;
    end if;
    seen_employee_numbers := array_append(seen_employee_numbers, lower(target_employee_number));
    if target_email is not null then
      if target_email = any(seen_emails) then
        raise exception using errcode = '23505', message = 'IMPORT_DUPLICATE_EMAIL:' || target_row_number::text;
      end if;
      seen_emails := array_append(seen_emails, target_email);
    end if;

    if exists (
      select 1 from public.employees employee
      where employee.organization_id = target_organization_id
        and lower(btrim(employee.employee_number)) = lower(target_employee_number)
    ) then
      raise exception using errcode = '23505', message = 'IMPORT_EMPLOYEE_NUMBER_EXISTS:' || target_row_number::text;
    end if;
    if target_email is not null and exists (
      select 1 from public.employee_private_details details
      where details.organization_id = target_organization_id
        and lower(btrim(details.email)) = target_email
    ) then
      raise exception using errcode = '23505', message = 'IMPORT_EMAIL_EXISTS:' || target_row_number::text;
    end if;

    select count(*), (array_agg(branch.id order by branch.id))[1], bool_and(branch.is_active)
    into target_branch_count, target_branch_id, target_branch_active
    from public.branches branch
    where branch.organization_id = target_organization_id
      and private.normalize_employee_import_name(branch.name)
        = private.normalize_employee_import_name(target_branch_name);
    if target_branch_count = 0 then
      raise exception using errcode = 'P0002', message = 'IMPORT_BRANCH_NOT_FOUND:' || target_row_number::text;
    end if;
    if target_branch_count > 1 then
      raise exception using errcode = 'P0001', message = 'IMPORT_BRANCH_AMBIGUOUS:' || target_row_number::text;
    end if;
    if not target_branch_active then
      raise exception using errcode = 'P0001', message = 'IMPORT_BRANCH_INACTIVE:' || target_row_number::text;
    end if;
    if target_role = 'MANAGER'
      and not private.has_manager_branch_scope(target_organization_id, target_branch_id) then
      raise exception using errcode = '42501', message = 'IMPORT_BRANCH_FORBIDDEN:' || target_row_number::text;
    end if;
  end loop;

  insert into public.employee_import_batches (
    organization_id, content_hash, total_rows,
    imported_employees, imported_assignments, created_by
  ) values (
    target_organization_id, p_content_hash, jsonb_array_length(p_rows),
    jsonb_array_length(p_rows), jsonb_array_length(p_rows), (select auth.uid())
  ) returning id into target_batch_id;

  for target_row in select value from jsonb_array_elements(p_rows)
  loop
    target_row_number := (target_row ->> 'rowNumber')::integer;
    target_employee_number := btrim(target_row ->> 'employeeNumber');
    target_full_name := btrim(target_row ->> 'fullName');
    target_email := nullif(lower(btrim(target_row ->> 'email')), '');
    target_job_title := nullif(btrim(target_row ->> 'jobTitle'), '');
    target_branch_name := btrim(target_row ->> 'branchName');
    target_assignment_type := (target_row ->> 'assignmentType')::public.branch_assignment_type;
    target_assignment_start_date := (target_row ->> 'assignmentStartDate')::date;

    select branch.id into target_branch_id
    from public.branches branch
    where branch.organization_id = target_organization_id
      and private.normalize_employee_import_name(branch.name)
        = private.normalize_employee_import_name(target_branch_name);

    insert into public.employees (
      organization_id, full_name, employee_number, job_title,
      employment_start_date, created_by
    ) values (
      target_organization_id, target_full_name, target_employee_number,
      target_job_title, target_assignment_start_date, (select auth.uid())
    ) returning id into target_employee_id;

    if target_email is not null then
      insert into public.employee_private_details (employee_id, organization_id, email)
      values (target_employee_id, target_organization_id, target_email);
    end if;

    insert into public.employee_branch_assignments (
      organization_id, employee_id, branch_id, assignment_type,
      start_date, created_by
    ) values (
      target_organization_id, target_employee_id, target_branch_id,
      target_assignment_type, target_assignment_start_date, (select auth.uid())
    ) returning id into target_assignment_id;

    insert into public.employee_import_rows (
      organization_id, batch_id, row_number, branch_id, employee_id,
      assignment_id, employee_number, assignment_type, assignment_start_date
    ) values (
      target_organization_id, target_batch_id, target_row_number,
      target_branch_id, target_employee_id, target_assignment_id,
      target_employee_number, target_assignment_type, target_assignment_start_date
    );
  end loop;

  begin
    request_headers := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    request_headers := null;
  end;
  target_request_id := coalesce(request_headers ->> 'x-request-id', gen_random_uuid()::text);
  insert into public.audit_logs (
    organization_id, actor_user_id, actor_type, action, resource_type,
    resource_id, request_id, after_state
  ) values (
    target_organization_id, (select auth.uid()), 'USER',
    'EMPLOYEE_IMPORT_COMMIT', 'employee_import_batches', target_batch_id,
    target_request_id,
    jsonb_build_object('rowCount', jsonb_array_length(p_rows), 'contentHash', p_content_hash)
  );

  return target_batch_id;
end;
$$;

revoke all on function public.commit_employee_import(text, jsonb) from public;
grant execute on function public.commit_employee_import(text, jsonb) to authenticated;
