create or replace function private.lock_timesheet_branches(p_branches jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  lock_target record;
begin
  for lock_target in
    select distinct
      (item ->> 'organizationId')::uuid as organization_id,
      (item ->> 'branchId')::uuid as branch_id
    from jsonb_array_elements(coalesce(p_branches, '[]'::jsonb)) item
    where item ->> 'organizationId' is not null
      and item ->> 'branchId' is not null
    order by organization_id, branch_id
  loop
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(
        'timesheet-branch:' || lock_target.organization_id::text || ':' || lock_target.branch_id::text,
        0
      )
    );
  end loop;
end;
$$;

create or replace function private.assert_timesheet_ranges_open(p_ranges jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  lock_target record;
begin
  for lock_target in
    with ranges as (
      select
        (item ->> 'organizationId')::uuid as organization_id,
        (item ->> 'branchId')::uuid as branch_id,
        (item ->> 'startDate')::date as start_date,
        (item ->> 'endDate')::date as end_date
      from jsonb_array_elements(coalesce(p_ranges, '[]'::jsonb)) item
      where item ->> 'organizationId' is not null
        and item ->> 'branchId' is not null
        and item ->> 'startDate' is not null
        and item ->> 'endDate' is not null
    ), target_months as (
      select distinct
        range.organization_id,
        range.branch_id,
        month_start::date as period_month
      from ranges range
      cross join lateral generate_series(
        date_trunc('month', range.start_date)::date,
        date_trunc('month', range.end_date)::date,
        interval '1 month'
      ) month_start
    )
    select organization_id, branch_id, period_month
    from target_months
    order by organization_id, branch_id, period_month
  loop
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(
        lock_target.organization_id::text || ':' || lock_target.branch_id::text || ':' || lock_target.period_month::text,
        0
      )
    );
  end loop;

  if exists (
    with ranges as (
      select
        (item ->> 'organizationId')::uuid as organization_id,
        (item ->> 'branchId')::uuid as branch_id,
        (item ->> 'startDate')::date as start_date,
        (item ->> 'endDate')::date as end_date
      from jsonb_array_elements(coalesce(p_ranges, '[]'::jsonb)) item
      where item ->> 'organizationId' is not null
        and item ->> 'branchId' is not null
        and item ->> 'startDate' is not null
        and item ->> 'endDate' is not null
    ), target_months as (
      select distinct
        range.organization_id,
        range.branch_id,
        month_start::date as period_month
      from ranges range
      cross join lateral generate_series(
        date_trunc('month', range.start_date)::date,
        date_trunc('month', range.end_date)::date,
        interval '1 month'
      ) month_start
    )
    select 1
    from target_months target
    join public.timesheet_periods period
      on period.organization_id = target.organization_id
      and period.branch_id = target.branch_id
      and period.period_month = target.period_month
    where period.status = 'CLOSED'
  ) then
    raise exception using errcode = 'P0001', message = 'PERIOD_CLOSED';
  end if;
end;
$$;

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
  perform private.assert_timesheet_ranges_open(
    jsonb_build_array(jsonb_build_object(
      'organizationId', p_organization_id,
      'branchId', p_branch_id,
      'startDate', p_local_date,
      'endDate', p_local_date
    ))
  );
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
  perform private.assert_timesheet_ranges_open(
    jsonb_build_array(jsonb_build_object(
      'organizationId', p_organization_id,
      'branchId', p_branch_id,
      'startDate', p_start_date,
      'endDate', p_end_date
    ))
  );
end;
$$;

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

  perform private.lock_timesheet_branches(
    jsonb_build_array(jsonb_build_object(
      'organizationId', target_organization_id,
      'branchId', p_branch_id
    ))
  );

  select * into target_period
  from public.timesheet_periods period
  where period.organization_id = target_organization_id
    and period.branch_id = p_branch_id
    and period.period_month = p_period_month;

  select count(*) into blocker_count
  from public.attendance_sessions session
  where session.organization_id = target_organization_id
    and session.branch_id = p_branch_id
    and session.state in ('WORKING', 'ON_BREAK', 'MISSING_CHECKOUT')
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
  if normalized_reason is null
    or char_length(normalized_reason) < 10
    or char_length(normalized_reason) > 500 then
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

create or replace function private.guard_attendance_timesheet_period()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_ranges jsonb;
begin
  target_ranges := jsonb_build_array(jsonb_build_object(
    'organizationId', new.organization_id,
    'branchId', new.branch_id,
    'startDate', (new.check_in_at at time zone 'Europe/Istanbul')::date,
    'endDate', (new.check_in_at at time zone 'Europe/Istanbul')::date
  ));
  if tg_op = 'UPDATE' then
    target_ranges := target_ranges || jsonb_build_array(jsonb_build_object(
      'organizationId', old.organization_id,
      'branchId', old.branch_id,
      'startDate', (old.check_in_at at time zone 'Europe/Istanbul')::date,
      'endDate', (old.check_in_at at time zone 'Europe/Istanbul')::date
    ));
  end if;
  perform private.assert_timesheet_ranges_open(target_ranges);
  return new;
end;
$$;

create or replace function private.guard_shift_timesheet_period()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_ranges jsonb;
begin
  target_ranges := jsonb_build_array(jsonb_build_object(
    'organizationId', new.organization_id,
    'branchId', new.branch_id,
    'startDate', new.planned_local_date,
    'endDate', new.planned_local_date
  ));
  if tg_op = 'UPDATE' then
    target_ranges := target_ranges || jsonb_build_array(jsonb_build_object(
      'organizationId', old.organization_id,
      'branchId', old.branch_id,
      'startDate', old.planned_local_date,
      'endDate', old.planned_local_date
    ));
  end if;
  perform private.assert_timesheet_ranges_open(target_ranges);
  return new;
end;
$$;

create or replace function private.guard_leave_timesheet_period()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_ranges jsonb;
begin
  target_ranges := jsonb_build_array(jsonb_build_object(
    'organizationId', new.organization_id,
    'branchId', new.branch_id,
    'startDate', new.start_date,
    'endDate', new.end_date
  ));
  if tg_op = 'UPDATE' then
    target_ranges := target_ranges || jsonb_build_array(jsonb_build_object(
      'organizationId', old.organization_id,
      'branchId', old.branch_id,
      'startDate', old.start_date,
      'endDate', old.end_date
    ));
  end if;
  perform private.assert_timesheet_ranges_open(target_ranges);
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
  target_ranges jsonb := '[]'::jsonb;
begin
  if tg_op = 'UPDATE' then
    if old.attendance_session_id is not null then
      select session.branch_id, (session.check_in_at at time zone 'Europe/Istanbul')::date
        into target_branch_id, target_date
      from public.attendance_sessions session
      where session.id = old.attendance_session_id
        and session.organization_id = old.organization_id;
    else
      select shift.branch_id, shift.planned_local_date into target_branch_id, target_date
      from public.shift_assignments shift
      where shift.id = old.shift_assignment_id
        and shift.organization_id = old.organization_id;
    end if;
    if target_branch_id is not null then
      target_ranges := target_ranges || jsonb_build_array(jsonb_build_object(
        'organizationId', old.organization_id,
        'branchId', target_branch_id,
        'startDate', target_date,
        'endDate', target_date
      ));
    end if;
  end if;

  target_branch_id := null;
  target_date := null;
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
    target_ranges := target_ranges || jsonb_build_array(jsonb_build_object(
      'organizationId', new.organization_id,
      'branchId', target_branch_id,
      'startDate', target_date,
      'endDate', target_date
    ));
  end if;
  perform private.assert_timesheet_ranges_open(target_ranges);
  return new;
end;
$$;

create or replace function private.guard_assignment_timesheet_period()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_branches jsonb;
  affected_start date;
  affected_end date;
begin
  target_branches := jsonb_build_array(jsonb_build_object(
    'organizationId', new.organization_id,
    'branchId', new.branch_id
  ));
  if tg_op = 'UPDATE' then
    target_branches := target_branches || jsonb_build_array(jsonb_build_object(
      'organizationId', old.organization_id,
      'branchId', old.branch_id
    ));
  end if;
  perform private.lock_timesheet_branches(target_branches);

  if tg_op = 'INSERT' then
    if exists (
      select 1 from public.timesheet_periods period
      where period.organization_id = new.organization_id
        and period.branch_id = new.branch_id
        and period.status = 'CLOSED'
        and daterange(period.period_month, (period.period_month + interval '1 month')::date, '[)')
          && daterange(new.start_date, coalesce(new.end_date, 'infinity'::date), '[]')
    ) then
      raise exception using errcode = 'P0001', message = 'PERIOD_CLOSED';
    end if;
    return new;
  end if;

  if row(old.organization_id, old.employee_id, old.branch_id, old.assignment_type, old.start_date)
    is distinct from
    row(new.organization_id, new.employee_id, new.branch_id, new.assignment_type, new.start_date) then
    if exists (
      select 1 from public.timesheet_periods period
      where period.status = 'CLOSED'
        and (
          (
            period.organization_id = old.organization_id
            and period.branch_id = old.branch_id
            and daterange(period.period_month, (period.period_month + interval '1 month')::date, '[)')
              && daterange(old.start_date, coalesce(old.end_date, 'infinity'::date), '[]')
          )
          or (
            period.organization_id = new.organization_id
            and period.branch_id = new.branch_id
            and daterange(period.period_month, (period.period_month + interval '1 month')::date, '[)')
              && daterange(new.start_date, coalesce(new.end_date, 'infinity'::date), '[]')
          )
        )
    ) then
      raise exception using errcode = 'P0001', message = 'PERIOD_CLOSED';
    end if;
    return new;
  end if;

  if old.end_date is distinct from new.end_date then
    if old.end_date is null then
      affected_start := new.end_date + 1;
      affected_end := '9999-12-30'::date;
    elsif new.end_date is null then
      affected_start := old.end_date + 1;
      affected_end := '9999-12-30'::date;
    else
      affected_start := least(old.end_date, new.end_date) + 1;
      affected_end := greatest(old.end_date, new.end_date);
    end if;

    if exists (
      select 1 from public.timesheet_periods period
      where period.organization_id = new.organization_id
        and period.branch_id = new.branch_id
        and period.status = 'CLOSED'
        and daterange(period.period_month, (period.period_month + interval '1 month')::date, '[)')
          && daterange(affected_start, affected_end, '[]')
    ) then
      raise exception using errcode = 'P0001', message = 'PERIOD_CLOSED';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.lock_timesheet_branches(jsonb) from public;
revoke all on function private.assert_timesheet_ranges_open(jsonb) from public;
