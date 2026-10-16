create type public.timesheet_period_status as enum ('OPEN', 'CLOSED');

create table public.timesheet_periods (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  branch_id uuid not null,
  period_month date not null,
  status public.timesheet_period_status not null default 'OPEN',
  current_version integer not null default 0,
  closed_at timestamptz,
  closed_by uuid references auth.users(id),
  reopened_at timestamptz,
  reopened_by uuid references auth.users(id),
  reopen_reason text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  constraint timesheet_periods_id_organization_key unique (id, organization_id),
  constraint timesheet_periods_branch_tenant_fkey foreign key (branch_id, organization_id)
    references public.branches(id, organization_id),
  constraint timesheet_periods_identity_key unique (organization_id, branch_id, period_month),
  constraint timesheet_periods_month_start check (period_month = date_trunc('month', period_month)::date),
  constraint timesheet_periods_version_nonnegative check (current_version >= 0),
  constraint timesheet_periods_reopen_reason_length check (
    reopen_reason is null or char_length(btrim(reopen_reason)) between 10 and 500
  )
);

create table public.timesheet_snapshots (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  period_id uuid not null,
  version integer not null,
  employee_id uuid not null,
  summary jsonb not null,
  content_hash text not null,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default statement_timestamp(),
  constraint timesheet_snapshots_period_tenant_fkey foreign key (period_id, organization_id)
    references public.timesheet_periods(id, organization_id),
  constraint timesheet_snapshots_employee_tenant_fkey foreign key (employee_id, organization_id)
    references public.employees(id, organization_id),
  constraint timesheet_snapshots_identity_key unique (period_id, version, employee_id),
  constraint timesheet_snapshots_version_positive check (version > 0),
  constraint timesheet_snapshots_summary_object check (jsonb_typeof(summary) = 'object'),
  constraint timesheet_snapshots_hash_shape check (content_hash ~ '^[a-f0-9]{64}$')
);

create index timesheet_periods_branch_month_idx
on public.timesheet_periods (organization_id, branch_id, period_month desc);

create index timesheet_snapshots_period_version_idx
on public.timesheet_snapshots (period_id, version desc);

create trigger timesheet_periods_set_updated_at
before update on public.timesheet_periods
for each row execute function private.set_updated_at();

create trigger timesheet_periods_write_audit_log
after insert or update on public.timesheet_periods
for each row execute function private.write_tenant_audit_log();

create trigger timesheet_snapshots_reject_change
before update or delete on public.timesheet_snapshots
for each row execute function private.reject_row_change();

alter table public.timesheet_periods enable row level security;
alter table public.timesheet_snapshots enable row level security;

create policy timesheet_periods_select_authorized
on public.timesheet_periods
for select
to authenticated
using (
  (select private.is_organization_owner(organization_id))
  or (select private.has_manager_branch_scope(organization_id, branch_id))
);

create policy timesheet_snapshots_select_authorized
on public.timesheet_snapshots
for select
to authenticated
using (
  exists (
    select 1
    from public.timesheet_periods period
    where period.id = period_id
      and period.organization_id = organization_id
      and (
        private.is_organization_owner(period.organization_id)
        or private.has_manager_branch_scope(period.organization_id, period.branch_id)
      )
  )
);

revoke all on table public.timesheet_periods from anon, authenticated;
revoke all on table public.timesheet_snapshots from anon, authenticated;

grant select on table public.timesheet_periods to authenticated;
grant select on table public.timesheet_snapshots to authenticated;

create or replace function public.preview_timesheet_closure(
  p_branch_id uuid,
  p_period_month date
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_organization_id uuid;
  target_period public.timesheet_periods%rowtype;
  blockers jsonb := '[]'::jsonb;
  blocker_count bigint;
begin
  if p_period_month <> date_trunc('month', p_period_month)::date then
    raise exception using errcode = '22023', message = 'period month must be the first day of a month';
  end if;

  select branch.organization_id into target_organization_id
  from public.branches branch
  where branch.id = p_branch_id;
  if target_organization_id is null then
    raise exception using errcode = 'P0002', message = 'branch not found';
  end if;
  if not private.is_organization_owner(target_organization_id)
    and not private.has_manager_branch_scope(target_organization_id, p_branch_id) then
    raise exception using errcode = '42501', message = 'branch access denied';
  end if;

  select * into target_period
  from public.timesheet_periods period
  where period.organization_id = target_organization_id
    and period.branch_id = p_branch_id
    and period.period_month = p_period_month;

  select count(*) into blocker_count
  from public.attendance_sessions session
  where session.organization_id = target_organization_id
    and session.branch_id = p_branch_id
    and session.state = 'MISSING_CHECKOUT'
    and (session.check_in_at at time zone 'Europe/Istanbul')::date >= p_period_month
    and (session.check_in_at at time zone 'Europe/Istanbul')::date < (p_period_month + interval '1 month')::date;
  if blocker_count > 0 then
    blockers := blockers || jsonb_build_array(jsonb_build_object('type', 'MISSING_CHECKOUT', 'count', blocker_count));
  end if;

  select count(*) into blocker_count
  from public.correction_requests request
  where request.organization_id = target_organization_id
    and request.status = 'PENDING'
    and (
      exists (
        select 1 from public.attendance_sessions session
        where session.id = request.attendance_session_id
          and session.organization_id = request.organization_id
          and session.branch_id = p_branch_id
          and (session.check_in_at at time zone 'Europe/Istanbul')::date >= p_period_month
          and (session.check_in_at at time zone 'Europe/Istanbul')::date < (p_period_month + interval '1 month')::date
      )
      or exists (
        select 1 from public.shift_assignments shift
        where shift.id = request.shift_assignment_id
          and shift.organization_id = request.organization_id
          and shift.branch_id = p_branch_id
          and shift.planned_local_date >= p_period_month
          and shift.planned_local_date < (p_period_month + interval '1 month')::date
      )
    );
  if blocker_count > 0 then
    blockers := blockers || jsonb_build_array(jsonb_build_object('type', 'PENDING_CORRECTION', 'count', blocker_count));
  end if;

  select count(*) into blocker_count
  from public.leave_requests request
  where request.organization_id = target_organization_id
    and request.branch_id = p_branch_id
    and request.status = 'PENDING'
    and request.start_date < (p_period_month + interval '1 month')::date
    and request.end_date >= p_period_month;
  if blocker_count > 0 then
    blockers := blockers || jsonb_build_array(jsonb_build_object('type', 'PENDING_LEAVE', 'count', blocker_count));
  end if;

  return jsonb_build_object(
    'branchId', p_branch_id,
    'periodMonth', p_period_month,
    'status', coalesce(target_period.status::text, 'OPEN'),
    'currentVersion', coalesce(target_period.current_version, 0),
    'canClose', jsonb_array_length(blockers) = 0 and coalesce(target_period.status::text, 'OPEN') = 'OPEN',
    'blockers', blockers
  );
end;
$$;

create or replace function private.timesheet_leave_days(
  p_employee_id uuid,
  p_branch_id uuid,
  p_period_month date,
  p_leave_type public.leave_type
)
returns numeric
language sql
stable
set search_path = ''
as $$
  select coalesce(sum(
    case
      when request.portion <> 'FULL_DAY' then 0.5::numeric
      else (
        least(request.end_date, (p_period_month + interval '1 month - 1 day')::date)
        - greatest(request.start_date, p_period_month)
        + 1
      )::numeric
    end
  ), 0::numeric)
  from public.leave_requests request
  where request.employee_id = p_employee_id
    and request.branch_id = p_branch_id
    and request.leave_type = p_leave_type
    and request.status = 'APPROVED'
    and request.start_date < (p_period_month + interval '1 month')::date
    and request.end_date >= p_period_month;
$$;

revoke all on function private.timesheet_leave_days(uuid, uuid, date, public.leave_type) from public;

create or replace function public.close_timesheet_period(
  p_branch_id uuid,
  p_period_month date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_organization_id uuid;
  target_period public.timesheet_periods%rowtype;
  preview jsonb;
  next_version integer;
begin
  select branch.organization_id into target_organization_id
  from public.branches branch
  where branch.id = p_branch_id;
  if target_organization_id is null then
    raise exception using errcode = 'P0002', message = 'branch not found';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(target_organization_id::text || ':' || p_branch_id::text || ':' || p_period_month::text, 0)
  );
  preview := public.preview_timesheet_closure(p_branch_id, p_period_month);
  if jsonb_array_length(preview -> 'blockers') > 0 then
    raise exception using errcode = 'P0001', message = 'TIMESHEET_BLOCKED';
  end if;

  insert into public.timesheet_periods (
    organization_id, branch_id, period_month, created_by
  ) values (
    target_organization_id, p_branch_id, p_period_month, (select auth.uid())
  ) on conflict (organization_id, branch_id, period_month) do nothing;

  select * into target_period
  from public.timesheet_periods period
  where period.organization_id = target_organization_id
    and period.branch_id = p_branch_id
    and period.period_month = p_period_month
  for update;

  if target_period.status = 'CLOSED' then
    return target_period.id;
  end if;
  next_version := target_period.current_version + 1;

  with activity_employees as (
    select session.employee_id
    from public.attendance_sessions session
    where session.organization_id = target_organization_id
      and session.branch_id = p_branch_id
      and (session.check_in_at at time zone 'Europe/Istanbul')::date >= p_period_month
      and (session.check_in_at at time zone 'Europe/Istanbul')::date < (p_period_month + interval '1 month')::date
    union
    select shift.employee_id
    from public.shift_assignments shift
    where shift.organization_id = target_organization_id
      and shift.branch_id = p_branch_id
      and shift.status = 'SCHEDULED'
      and shift.planned_local_date >= p_period_month
      and shift.planned_local_date < (p_period_month + interval '1 month')::date
    union
    select request.employee_id
    from public.leave_requests request
    where request.organization_id = target_organization_id
      and request.branch_id = p_branch_id
      and request.status = 'APPROVED'
      and request.start_date < (p_period_month + interval '1 month')::date
      and request.end_date >= p_period_month
  ), summaries as (
    select employee.id as employee_id,
      jsonb_build_object(
        'employeeId', employee.id,
        'employeeName', employee.full_name,
        'employeeNumber', employee.employee_number,
        'workedSeconds', coalesce((select sum(session.net_work_seconds) from public.attendance_sessions session where session.employee_id = employee.id and session.branch_id = p_branch_id and (session.check_in_at at time zone 'Europe/Istanbul')::date >= p_period_month and (session.check_in_at at time zone 'Europe/Istanbul')::date < (p_period_month + interval '1 month')::date), 0),
        'breakSeconds', coalesce((select sum(session.total_break_seconds) from public.attendance_sessions session where session.employee_id = employee.id and session.branch_id = p_branch_id and (session.check_in_at at time zone 'Europe/Istanbul')::date >= p_period_month and (session.check_in_at at time zone 'Europe/Istanbul')::date < (p_period_month + interval '1 month')::date), 0),
        'scheduledSeconds', coalesce((select sum(greatest(0, extract(epoch from (shift.planned_end_at - shift.planned_start_at))::integer)) from public.shift_assignments shift where shift.employee_id = employee.id and shift.branch_id = p_branch_id and shift.status = 'SCHEDULED' and shift.planned_local_date >= p_period_month and shift.planned_local_date < (p_period_month + interval '1 month')::date), 0),
        'attendedDays', (select count(distinct (session.check_in_at at time zone 'Europe/Istanbul')::date) from public.attendance_sessions session where session.employee_id = employee.id and session.branch_id = p_branch_id and (session.check_in_at at time zone 'Europe/Istanbul')::date >= p_period_month and (session.check_in_at at time zone 'Europe/Istanbul')::date < (p_period_month + interval '1 month')::date),
        'scheduledDays', (select count(distinct shift.planned_local_date) from public.shift_assignments shift where shift.employee_id = employee.id and shift.branch_id = p_branch_id and shift.status = 'SCHEDULED' and shift.planned_local_date >= p_period_month and shift.planned_local_date < (p_period_month + interval '1 month')::date),
        'noShowDays', (select count(distinct shift.planned_local_date) from public.shift_assignments shift where shift.employee_id = employee.id and shift.branch_id = p_branch_id and shift.status = 'SCHEDULED' and shift.planned_local_date >= p_period_month and shift.planned_local_date < (p_period_month + interval '1 month')::date and shift.planned_end_at < statement_timestamp() and shift.absence_excused_at is null and not exists (select 1 from public.attendance_sessions session where session.shift_assignment_id = shift.id) and not exists (select 1 from public.leave_requests request where request.employee_id = employee.id and request.branch_id = p_branch_id and request.status = 'APPROVED' and shift.planned_local_date between request.start_date and request.end_date)),
        'missingCheckoutCount', (select count(*) from public.attendance_sessions session where session.employee_id = employee.id and session.branch_id = p_branch_id and session.state = 'MISSING_CHECKOUT' and (session.check_in_at at time zone 'Europe/Istanbul')::date >= p_period_month and (session.check_in_at at time zone 'Europe/Istanbul')::date < (p_period_month + interval '1 month')::date),
        'lateCount', (select count(*) from public.attendance_sessions session where session.employee_id = employee.id and session.branch_id = p_branch_id and coalesce(session.late_beyond_tolerance_seconds, 0) > 0 and (session.check_in_at at time zone 'Europe/Istanbul')::date >= p_period_month and (session.check_in_at at time zone 'Europe/Istanbul')::date < (p_period_month + interval '1 month')::date),
        'leaveDays', jsonb_build_object(
          'annual', private.timesheet_leave_days(employee.id, p_branch_id, p_period_month, 'ANNUAL'),
          'sick', private.timesheet_leave_days(employee.id, p_branch_id, p_period_month, 'SICK'),
          'unpaid', private.timesheet_leave_days(employee.id, p_branch_id, p_period_month, 'UNPAID'),
          'excuse', private.timesheet_leave_days(employee.id, p_branch_id, p_period_month, 'EXCUSE'),
          'other', private.timesheet_leave_days(employee.id, p_branch_id, p_period_month, 'OTHER')
        ),
        'annualLeaveBalanceDays', coalesce((select sum(tx.amount_days) from public.leave_balance_transactions tx where tx.employee_id = employee.id and tx.leave_type = 'ANNUAL'), 0)
      ) as summary
    from public.employees employee
    join activity_employees activity on activity.employee_id = employee.id
    where employee.organization_id = target_organization_id
  )
  insert into public.timesheet_snapshots (
    organization_id, period_id, version, employee_id, summary, content_hash, created_by
  )
  select target_organization_id, target_period.id, next_version, summary.employee_id,
    summary.summary,
    pg_catalog.encode(extensions.digest(pg_catalog.convert_to(summary.summary::text, 'UTF8'), 'sha256'), 'hex'),
    (select auth.uid())
  from summaries summary;

  update public.timesheet_periods
  set status = 'CLOSED', current_version = next_version,
      closed_at = statement_timestamp(), closed_by = (select auth.uid()),
      reopened_at = null, reopened_by = null, reopen_reason = null
  where id = target_period.id;
  return target_period.id;
end;
$$;

create or replace function public.reopen_timesheet_period(
  p_period_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_period public.timesheet_periods%rowtype;
  normalized_reason text := btrim(p_reason);
begin
  if char_length(normalized_reason) < 10 or char_length(normalized_reason) > 500 then
    raise exception using errcode = '22023', message = 'reopen reason must contain 10 to 500 characters';
  end if;
  select * into target_period from public.timesheet_periods where id = p_period_id for update;
  if target_period.id is null then
    raise exception using errcode = 'P0002', message = 'timesheet period not found';
  end if;
  if not private.is_organization_owner(target_period.organization_id) then
    raise exception using errcode = '42501', message = 'only an owner can reopen a period';
  end if;
  if target_period.status = 'OPEN' then
    return;
  end if;
  update public.timesheet_periods
  set status = 'OPEN', reopened_at = statement_timestamp(),
      reopened_by = (select auth.uid()), reopen_reason = normalized_reason
  where id = p_period_id;
end;
$$;

revoke all on function public.preview_timesheet_closure(uuid, date) from public;
revoke all on function public.close_timesheet_period(uuid, date) from public;
revoke all on function public.reopen_timesheet_period(uuid, text) from public;
grant execute on function public.preview_timesheet_closure(uuid, date) to authenticated;
grant execute on function public.close_timesheet_period(uuid, date) to authenticated;
grant execute on function public.reopen_timesheet_period(uuid, text) to authenticated;

create or replace function private.assert_timesheet_period_open(
  p_organization_id uuid,
  p_branch_id uuid,
  p_local_date date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.timesheet_periods period
    where period.organization_id = p_organization_id
      and period.branch_id = p_branch_id
      and period.period_month = date_trunc('month', p_local_date)::date
      and period.status = 'CLOSED'
  ) then
    raise exception using errcode = 'P0001', message = 'PERIOD_CLOSED';
  end if;
end;
$$;

create or replace function private.assert_timesheet_range_open(
  p_organization_id uuid,
  p_branch_id uuid,
  p_start_date date,
  p_end_date date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.timesheet_periods period
    where period.organization_id = p_organization_id
      and period.branch_id = p_branch_id
      and period.status = 'CLOSED'
      and daterange(period.period_month, (period.period_month + interval '1 month')::date, '[)')
        && daterange(p_start_date, p_end_date + 1, '[)')
  ) then
    raise exception using errcode = 'P0001', message = 'PERIOD_CLOSED';
  end if;
end;
$$;

create or replace function private.guard_attendance_timesheet_period()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    perform private.assert_timesheet_period_open(old.organization_id, old.branch_id, (old.check_in_at at time zone 'Europe/Istanbul')::date);
  end if;
  perform private.assert_timesheet_period_open(new.organization_id, new.branch_id, (new.check_in_at at time zone 'Europe/Istanbul')::date);
  return new;
end;
$$;

create or replace function private.guard_shift_timesheet_period()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    perform private.assert_timesheet_period_open(old.organization_id, old.branch_id, old.planned_local_date);
  end if;
  perform private.assert_timesheet_period_open(new.organization_id, new.branch_id, new.planned_local_date);
  return new;
end;
$$;

create or replace function private.guard_leave_timesheet_period()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    perform private.assert_timesheet_range_open(old.organization_id, old.branch_id, old.start_date, old.end_date);
  end if;
  perform private.assert_timesheet_range_open(new.organization_id, new.branch_id, new.start_date, new.end_date);
  return new;
end;
$$;

create or replace function private.guard_correction_timesheet_period()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_branch_id uuid;
  target_date date;
begin
  if new.attendance_session_id is not null then
    select session.branch_id, (session.check_in_at at time zone 'Europe/Istanbul')::date
      into target_branch_id, target_date
    from public.attendance_sessions session
    where session.id = new.attendance_session_id
      and session.organization_id = new.organization_id;
  else
    select shift.branch_id, shift.planned_local_date into target_branch_id, target_date
    from public.shift_assignments shift
    where shift.id = new.shift_assignment_id
      and shift.organization_id = new.organization_id;
  end if;
  if target_branch_id is not null then
    perform private.assert_timesheet_period_open(new.organization_id, target_branch_id, target_date);
  end if;
  return new;
end;
$$;

create or replace function private.guard_assignment_timesheet_period()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    perform private.assert_timesheet_range_open(old.organization_id, old.branch_id, old.start_date, coalesce(old.end_date, '9999-12-30'::date));
  end if;
  perform private.assert_timesheet_range_open(new.organization_id, new.branch_id, new.start_date, coalesce(new.end_date, '9999-12-30'::date));
  return new;
end;
$$;

revoke all on function private.assert_timesheet_period_open(uuid, uuid, date) from public;
revoke all on function private.assert_timesheet_range_open(uuid, uuid, date, date) from public;
revoke all on function private.guard_attendance_timesheet_period() from public;
revoke all on function private.guard_shift_timesheet_period() from public;
revoke all on function private.guard_leave_timesheet_period() from public;
revoke all on function private.guard_correction_timesheet_period() from public;
revoke all on function private.guard_assignment_timesheet_period() from public;

create trigger attendance_sessions_guard_closed_period
before insert or update on public.attendance_sessions
for each row execute function private.guard_attendance_timesheet_period();

create trigger shift_assignments_guard_closed_period
before insert or update on public.shift_assignments
for each row execute function private.guard_shift_timesheet_period();

create trigger leave_requests_guard_closed_period
before insert or update on public.leave_requests
for each row execute function private.guard_leave_timesheet_period();

create trigger correction_requests_guard_closed_period
before insert or update on public.correction_requests
for each row execute function private.guard_correction_timesheet_period();

create trigger employee_branch_assignments_guard_closed_period
before insert or update on public.employee_branch_assignments
for each row execute function private.guard_assignment_timesheet_period();
