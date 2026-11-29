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

  if old.status = 'SCHEDULED'
    and new.status = 'CANCELLED'
    and exists (
      select 1
      from public.attendance_sessions session
      where session.shift_assignment_id = old.id
    ) then
    raise exception using errcode = '23514', message = 'shift with attendance cannot be cancelled';
  end if;

  return new;
end;
$$;

create or replace function private.validate_attendance_shift_link()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  target_shift_status public.shift_assignment_status;
begin
  if new.shift_assignment_id is null
    or (
      tg_op = 'UPDATE'
      and new.shift_assignment_id is not distinct from old.shift_assignment_id
    ) then
    return new;
  end if;

  select shift.status into target_shift_status
  from public.shift_assignments shift
  where shift.id = new.shift_assignment_id
  for update;

  if target_shift_status is distinct from 'SCHEDULED' then
    raise exception using
      errcode = '23514',
      message = 'attendance cannot reference a cancelled shift';
  end if;

  return new;
end;
$$;

create trigger attendance_sessions_validate_shift_link
before insert or update of shift_assignment_id on public.attendance_sessions
for each row execute function private.validate_attendance_shift_link();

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

  target_start_at := (p_planned_local_date + effective_start_time) at time zone 'Europe/Istanbul';
  target_end_at := (
    p_planned_local_date
    + case when effective_end_time <= effective_start_time then 1 else 0 end
    + effective_end_time
  ) at time zone 'Europe/Istanbul';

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
      p_planned_local_date,
      (target_end_at at time zone 'Europe/Istanbul')::date,
      (select auth.uid()), (select auth.uid())
    );
  end if;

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
  from public.shift_assignments
  where id = p_shift_id and status = 'SCHEDULED'
  for update;

  if target_organization_id is null then
    raise exception using errcode = 'P0002', message = 'scheduled shift not found';
  end if;
  if not private.can_manage_workforce_branch(target_organization_id, target_branch_id) then
    raise exception using errcode = '42501', message = 'not authorized for shift';
  end if;
  if exists (
    select 1
    from public.attendance_sessions session
    where session.shift_assignment_id = p_shift_id
  ) then
    raise exception using errcode = '23514', message = 'shift with attendance cannot be cancelled';
  end if;

  update public.shift_assignments
  set status = 'CANCELLED', cancelled_at = statement_timestamp(), cancelled_by = (select auth.uid())
  where id = p_shift_id;
end;
$$;

revoke all on function public.create_shift_assignment(uuid, uuid, date, uuid, time, time, integer, integer, integer, boolean) from public;
revoke all on function public.cancel_shift_assignment(uuid) from public;
grant execute on function public.create_shift_assignment(uuid, uuid, date, uuid, time, time, integer, integer, integer, boolean) to authenticated;
grant execute on function public.cancel_shift_assignment(uuid) to authenticated;
