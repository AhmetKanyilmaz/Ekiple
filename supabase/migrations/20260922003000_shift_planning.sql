create type public.shift_assignment_status as enum ('SCHEDULED', 'CANCELLED');

create table public.shift_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  branch_id uuid,
  name text not null,
  start_time time not null,
  end_time time not null,
  is_overnight boolean generated always as (end_time <= start_time) stored,
  expected_break_minutes integer not null default 0,
  late_tolerance_minutes integer not null default 0,
  early_departure_tolerance_minutes integer not null default 0,
  is_active boolean not null default true,
  deactivated_at timestamptz,
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  constraint shift_templates_id_organization_unique unique (id, organization_id),
  constraint shift_templates_branch_tenant_fkey foreign key (branch_id, organization_id)
    references public.branches (id, organization_id) on delete restrict,
  constraint shift_templates_name_length check (char_length(btrim(name)) between 2 and 120),
  constraint shift_templates_break_range check (expected_break_minutes between 0 and 720),
  constraint shift_templates_late_range check (late_tolerance_minutes between 0 and 180),
  constraint shift_templates_early_range check (early_departure_tolerance_minutes between 0 and 180),
  constraint shift_templates_deactivation_state check (
    (is_active and deactivated_at is null)
    or (not is_active and deactivated_at is not null)
  )
);

create unique index shift_templates_active_name_unique_idx
on public.shift_templates (
  organization_id,
  coalesce(branch_id, '00000000-0000-0000-0000-000000000000'::uuid),
  lower(btrim(name))
)
where is_active;

create table public.shift_assignments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  employee_id uuid not null,
  branch_id uuid not null,
  shift_template_id uuid,
  planned_local_date date not null,
  planned_start_at timestamptz not null,
  planned_end_at timestamptz not null,
  plan_snapshot jsonb not null,
  status public.shift_assignment_status not null default 'SCHEDULED',
  cancelled_at timestamptz,
  cancelled_by uuid references auth.users (id) on delete restrict,
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  constraint shift_assignments_id_organization_unique unique (id, organization_id),
  constraint shift_assignments_employee_tenant_fkey foreign key (employee_id, organization_id)
    references public.employees (id, organization_id) on delete restrict,
  constraint shift_assignments_branch_tenant_fkey foreign key (branch_id, organization_id)
    references public.branches (id, organization_id) on delete restrict,
  constraint shift_assignments_template_tenant_fkey foreign key (shift_template_id, organization_id)
    references public.shift_templates (id, organization_id) on delete restrict,
  constraint shift_assignments_time_order check (planned_end_at > planned_start_at),
  constraint shift_assignments_snapshot_object check (jsonb_typeof(plan_snapshot) = 'object'),
  constraint shift_assignments_cancellation_state check (
    (status = 'SCHEDULED' and cancelled_at is null and cancelled_by is null)
    or (status = 'CANCELLED' and cancelled_at is not null and cancelled_by is not null)
  ),
  constraint shift_assignments_no_employee_overlap exclude using gist (
    employee_id with =,
    tstzrange(planned_start_at, planned_end_at, '[)') with &&
  ) where (status = 'SCHEDULED')
);

create index shift_assignments_branch_date_idx
on public.shift_assignments (organization_id, branch_id, planned_local_date);

create index shift_assignments_employee_date_idx
on public.shift_assignments (organization_id, employee_id, planned_local_date);

create trigger shift_templates_set_updated_at
before update on public.shift_templates
for each row execute function private.set_updated_at();

create trigger shift_assignments_set_updated_at
before update on public.shift_assignments
for each row execute function private.set_updated_at();

create trigger shift_templates_reject_delete
before delete on public.shift_templates
for each row execute function private.reject_row_change();

create trigger shift_assignments_reject_delete
before delete on public.shift_assignments
for each row execute function private.reject_row_change();

create or replace function private.validate_shift_assignment_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.organization_id is distinct from old.organization_id
    or new.employee_id is distinct from old.employee_id
    or new.branch_id is distinct from old.branch_id
    or new.shift_template_id is distinct from old.shift_template_id
    or new.planned_local_date is distinct from old.planned_local_date
    or new.planned_start_at is distinct from old.planned_start_at
    or new.planned_end_at is distinct from old.planned_end_at
    or new.plan_snapshot is distinct from old.plan_snapshot
    or new.created_by is distinct from old.created_by then
    raise exception using errcode = '23514', message = 'planned shift fields are immutable';
  end if;

  if old.status = 'CANCELLED' and new.status is distinct from old.status then
    raise exception using errcode = '23514', message = 'cancelled shifts cannot be reopened';
  end if;
  return new;
end;
$$;

create trigger shift_assignments_validate_update
before update on public.shift_assignments
for each row execute function private.validate_shift_assignment_update();

create or replace function private.write_shift_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_headers jsonb;
begin
  begin
    request_headers := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    request_headers := null;
  end;

  insert into public.audit_logs (
    organization_id, actor_user_id, actor_type, action, resource_type,
    resource_id, request_id, before_state, after_state
  ) values (
    coalesce(new.organization_id, old.organization_id),
    (select auth.uid()),
    case when (select auth.uid()) is null then 'SYSTEM' else 'USER' end,
    upper(tg_table_name || '_' || tg_op),
    tg_table_name,
    coalesce(new.id, old.id),
    coalesce(request_headers ->> 'x-request-id', gen_random_uuid()::text),
    case when tg_op = 'INSERT' then null else jsonb_build_object(
      'status', to_jsonb(old) -> 'status',
      'isActive', to_jsonb(old) -> 'is_active'
    ) end,
    jsonb_build_object(
      'status', to_jsonb(new) -> 'status',
      'isActive', to_jsonb(new) -> 'is_active'
    )
  );
  return new;
end;
$$;

create trigger shift_templates_write_audit
after insert or update on public.shift_templates
for each row execute function private.write_shift_audit_log();

create trigger shift_assignments_write_audit
after insert or update on public.shift_assignments
for each row execute function private.write_shift_audit_log();

alter table public.shift_templates enable row level security;
alter table public.shift_assignments enable row level security;

create policy shift_templates_select_authorized on public.shift_templates
for select to authenticated using (
  (select private.is_organization_owner(organization_id))
  or (
    (select private.has_active_membership(organization_id))
    and branch_id is null
  )
  or (
    branch_id is not null
    and (select private.has_manager_branch_scope(organization_id, branch_id))
  )
  or (
    branch_id is not null
    and (select private.is_employee_assigned_to_branch(organization_id, branch_id))
  )
);

create policy shift_assignments_select_authorized on public.shift_assignments
for select to authenticated using (
  (select private.is_organization_owner(organization_id))
  or (select private.has_manager_branch_scope(organization_id, branch_id))
  or (select private.is_employee_self(employee_id))
);

revoke all on table public.shift_templates from anon, authenticated;
revoke all on table public.shift_assignments from anon, authenticated;
grant select on table public.shift_templates to authenticated;
grant select on table public.shift_assignments to authenticated;

create or replace function public.create_shift_template(
  p_branch_id uuid,
  p_name text,
  p_start_time time,
  p_end_time time,
  p_expected_break_minutes integer,
  p_late_tolerance_minutes integer,
  p_early_departure_tolerance_minutes integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_organization_id uuid;
  target_template_id uuid;
begin
  if p_branch_id is null then
    select membership.organization_id into target_organization_id
    from public.organization_memberships membership
    where membership.user_id = (select auth.uid())
      and membership.role = 'OWNER'
      and membership.status = 'ACTIVE';
  else
    select branch.organization_id into target_organization_id
    from public.branches branch where branch.id = p_branch_id and branch.is_active;
    if target_organization_id is not null
      and not private.can_manage_workforce_branch(target_organization_id, p_branch_id) then
      raise exception using errcode = '42501', message = 'not authorized for branch';
    end if;
  end if;

  if target_organization_id is null then
    raise exception using errcode = '42501', message = 'not authorized for template';
  end if;

  insert into public.shift_templates (
    organization_id, branch_id, name, start_time, end_time,
    expected_break_minutes, late_tolerance_minutes,
    early_departure_tolerance_minutes, created_by
  ) values (
    target_organization_id, p_branch_id, btrim(p_name), p_start_time, p_end_time,
    p_expected_break_minutes, p_late_tolerance_minutes,
    p_early_departure_tolerance_minutes, (select auth.uid())
  ) returning id into target_template_id;
  return target_template_id;
end;
$$;

create or replace function public.set_shift_template_active(
  p_template_id uuid,
  p_is_active boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_organization_id uuid;
  target_branch_id uuid;
begin
  select organization_id, branch_id into target_organization_id, target_branch_id
  from public.shift_templates where id = p_template_id;
  if target_organization_id is null then
    raise exception using errcode = 'P0002', message = 'template not found';
  end if;
  if target_branch_id is null then
    if not private.is_organization_owner(target_organization_id) then
      raise exception using errcode = '42501', message = 'owner required';
    end if;
  elsif not private.can_manage_workforce_branch(target_organization_id, target_branch_id) then
    raise exception using errcode = '42501', message = 'not authorized for branch';
  end if;

  update public.shift_templates
  set is_active = p_is_active,
      deactivated_at = case when p_is_active then null else statement_timestamp() end
  where id = p_template_id;
end;
$$;

create or replace function public.create_shift_assignment(
  p_employee_id uuid,
  p_branch_id uuid,
  p_planned_local_date date,
  p_shift_template_id uuid default null,
  p_start_time time default null,
  p_end_time time default null,
  p_expected_break_minutes integer default 0,
  p_late_tolerance_minutes integer default 0,
  p_early_departure_tolerance_minutes integer default 0,
  p_create_support_assignment boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_organization_id uuid;
  target_employee_status public.employee_status;
  template_record public.shift_templates%rowtype;
  effective_start_time time;
  effective_end_time time;
  effective_break integer;
  effective_late integer;
  effective_early integer;
  effective_name text;
  target_start_at timestamptz;
  target_end_at timestamptz;
  target_shift_id uuid;
  has_branch_assignment boolean;
begin
  select employee.organization_id, employee.status
  into target_organization_id, target_employee_status
  from public.employees employee
  where employee.id = p_employee_id for update;

  if target_organization_id is null or target_employee_status <> 'ACTIVE' then
    raise exception using errcode = '23514', message = 'employee must be active';
  end if;
  if not exists (
    select 1 from public.branches branch
    where branch.id = p_branch_id
      and branch.organization_id = target_organization_id
      and branch.is_active
  ) then
    raise exception using errcode = 'P0002', message = 'active branch not found';
  end if;
  if not private.can_manage_workforce_branch(target_organization_id, p_branch_id) then
    raise exception using errcode = '42501', message = 'not authorized for shift branch';
  end if;

  if p_shift_template_id is not null then
    select * into template_record from public.shift_templates template
    where template.id = p_shift_template_id
      and template.organization_id = target_organization_id
      and template.is_active
      and (template.branch_id is null or template.branch_id = p_branch_id);
    if not found then
      raise exception using errcode = 'P0002', message = 'active template not found';
    end if;
    effective_start_time := template_record.start_time;
    effective_end_time := template_record.end_time;
    effective_break := template_record.expected_break_minutes;
    effective_late := template_record.late_tolerance_minutes;
    effective_early := template_record.early_departure_tolerance_minutes;
    effective_name := template_record.name;
  else
    if p_start_time is null or p_end_time is null then
      raise exception using errcode = '23514', message = 'ad hoc shift requires start and end time';
    end if;
    effective_start_time := p_start_time;
    effective_end_time := p_end_time;
    effective_break := p_expected_break_minutes;
    effective_late := p_late_tolerance_minutes;
    effective_early := p_early_departure_tolerance_minutes;
    effective_name := 'Özel vardiya';
  end if;

  select exists (
    select 1 from public.employee_branch_assignments assignment
    where assignment.employee_id = p_employee_id
      and assignment.branch_id = p_branch_id
      and assignment.start_date <= p_planned_local_date
      and (assignment.end_date is null or assignment.end_date >= p_planned_local_date)
  ) into has_branch_assignment;

  if not has_branch_assignment then
    if not p_create_support_assignment then
      raise exception using errcode = '23514', message = 'employee has no branch assignment';
    end if;
    if not private.is_organization_owner(target_organization_id)
      and not private.manager_can_manage_employee(target_organization_id, p_employee_id) then
      raise exception using errcode = '42501', message = 'owner or primary manager required for support assignment';
    end if;
    insert into public.employee_branch_assignments (
      organization_id, employee_id, branch_id, assignment_type,
      start_date, end_date, created_by, ended_by
    ) values (
      target_organization_id, p_employee_id, p_branch_id, 'SUPPORT',
      p_planned_local_date, p_planned_local_date, (select auth.uid()), (select auth.uid())
    );
  end if;

  target_start_at := (p_planned_local_date + effective_start_time) at time zone 'Europe/Istanbul';
  target_end_at := (
    p_planned_local_date
    + case when effective_end_time <= effective_start_time then 1 else 0 end
    + effective_end_time
  ) at time zone 'Europe/Istanbul';

  insert into public.shift_assignments (
    organization_id, employee_id, branch_id, shift_template_id,
    planned_local_date, planned_start_at, planned_end_at, plan_snapshot, created_by
  ) values (
    target_organization_id, p_employee_id, p_branch_id, p_shift_template_id,
    p_planned_local_date, target_start_at, target_end_at,
    jsonb_build_object(
      'name', effective_name,
      'startTime', effective_start_time,
      'endTime', effective_end_time,
      'isOvernight', effective_end_time <= effective_start_time,
      'expectedBreakMinutes', effective_break,
      'lateToleranceMinutes', effective_late,
      'earlyDepartureToleranceMinutes', effective_early,
      'timezone', 'Europe/Istanbul',
      'ruleVersion', 1
    ),
    (select auth.uid())
  ) returning id into target_shift_id;
  return target_shift_id;
end;
$$;

create or replace function public.cancel_shift_assignment(p_shift_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_organization_id uuid;
  target_branch_id uuid;
begin
  select organization_id, branch_id into target_organization_id, target_branch_id
  from public.shift_assignments where id = p_shift_id and status = 'SCHEDULED';
  if target_organization_id is null then
    raise exception using errcode = 'P0002', message = 'scheduled shift not found';
  end if;
  if not private.can_manage_workforce_branch(target_organization_id, target_branch_id) then
    raise exception using errcode = '42501', message = 'not authorized for shift';
  end if;
  update public.shift_assignments
  set status = 'CANCELLED', cancelled_at = statement_timestamp(), cancelled_by = (select auth.uid())
  where id = p_shift_id;
end;
$$;

revoke all on function public.create_shift_template(uuid, text, time, time, integer, integer, integer) from public;
revoke all on function public.set_shift_template_active(uuid, boolean) from public;
revoke all on function public.create_shift_assignment(uuid, uuid, date, uuid, time, time, integer, integer, integer, boolean) from public;
revoke all on function public.cancel_shift_assignment(uuid) from public;
grant execute on function public.create_shift_template(uuid, text, time, time, integer, integer, integer) to authenticated;
grant execute on function public.set_shift_template_active(uuid, boolean) to authenticated;
grant execute on function public.create_shift_assignment(uuid, uuid, date, uuid, time, time, integer, integer, integer, boolean) to authenticated;
grant execute on function public.cancel_shift_assignment(uuid) to authenticated;
