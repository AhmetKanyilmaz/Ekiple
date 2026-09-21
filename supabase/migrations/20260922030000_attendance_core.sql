create type public.attendance_state as enum (
  'WORKING',
  'ON_BREAK',
  'CHECKED_OUT',
  'MISSING_CHECKOUT'
);

create type public.attendance_event_type as enum (
  'CHECK_IN',
  'BREAK_START',
  'BREAK_END',
  'CHECK_OUT',
  'MISSING_CHECKOUT'
);

create table public.attendance_sessions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  employee_id uuid not null,
  branch_id uuid not null,
  shift_assignment_id uuid,
  state public.attendance_state not null,
  check_in_at timestamptz not null,
  check_out_at timestamptz,
  current_break_started_at timestamptz,
  total_break_seconds integer not null default 0,
  net_work_seconds integer,
  planned_start_at timestamptz,
  planned_end_at timestamptz,
  plan_snapshot jsonb,
  is_unscheduled boolean not null,
  shift_branch_mismatch boolean not null default false,
  checkout_branch_mismatch boolean not null default false,
  break_duration_exceeded boolean not null default false,
  potential_missing_checkout boolean not null default false,
  late_deviation_seconds integer,
  late_beyond_tolerance_seconds integer,
  early_departure_deviation_seconds integer,
  early_departure_beyond_tolerance_seconds integer,
  calculation_rule_version integer not null default 1,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  constraint attendance_sessions_id_organization_unique unique (id, organization_id),
  constraint attendance_sessions_employee_tenant_fkey foreign key (employee_id, organization_id)
    references public.employees (id, organization_id) on delete restrict,
  constraint attendance_sessions_branch_tenant_fkey foreign key (branch_id, organization_id)
    references public.branches (id, organization_id) on delete restrict,
  constraint attendance_sessions_shift_tenant_fkey foreign key (shift_assignment_id, organization_id)
    references public.shift_assignments (id, organization_id) on delete restrict,
  constraint attendance_sessions_shift_once unique (shift_assignment_id),
  constraint attendance_sessions_plan_state check (
    (is_unscheduled and shift_assignment_id is null and planned_start_at is null and planned_end_at is null)
    or (
      not is_unscheduled and shift_assignment_id is not null
      and planned_start_at is not null and planned_end_at is not null
      and plan_snapshot is not null
    )
  ),
  constraint attendance_sessions_snapshot_object check (
    plan_snapshot is null or jsonb_typeof(plan_snapshot) = 'object'
  ),
  constraint attendance_sessions_projection_nonnegative check (
    total_break_seconds >= 0
    and (net_work_seconds is null or net_work_seconds >= 0)
    and (late_deviation_seconds is null or late_deviation_seconds >= 0)
    and (late_beyond_tolerance_seconds is null or late_beyond_tolerance_seconds >= 0)
    and (early_departure_deviation_seconds is null or early_departure_deviation_seconds >= 0)
    and (early_departure_beyond_tolerance_seconds is null or early_departure_beyond_tolerance_seconds >= 0)
  ),
  constraint attendance_sessions_state_projection check (
    (state = 'WORKING' and check_out_at is null and current_break_started_at is null)
    or (state = 'ON_BREAK' and check_out_at is null and current_break_started_at is not null)
    or (state = 'CHECKED_OUT' and check_out_at is not null and current_break_started_at is null)
    or (state = 'MISSING_CHECKOUT' and check_out_at is null)
  )
);

create unique index attendance_sessions_one_active_employee_idx
on public.attendance_sessions (employee_id)
where state in ('WORKING', 'ON_BREAK');

create index attendance_sessions_branch_time_idx
on public.attendance_sessions (organization_id, branch_id, check_in_at desc);

create index attendance_sessions_employee_time_idx
on public.attendance_sessions (organization_id, employee_id, check_in_at desc);

create table public.attendance_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  employee_id uuid not null,
  session_id uuid not null,
  event_type public.attendance_event_type not null,
  occurred_at timestamptz not null default statement_timestamp(),
  branch_id uuid,
  entry_point_id uuid,
  idempotency_key uuid not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default statement_timestamp(),
  constraint attendance_events_session_tenant_fkey foreign key (session_id, organization_id)
    references public.attendance_sessions (id, organization_id) on delete restrict,
  constraint attendance_events_employee_tenant_fkey foreign key (employee_id, organization_id)
    references public.employees (id, organization_id) on delete restrict,
  constraint attendance_events_branch_tenant_fkey foreign key (branch_id, organization_id)
    references public.branches (id, organization_id) on delete restrict,
  constraint attendance_events_entry_tenant_fkey foreign key (entry_point_id, organization_id)
    references public.qr_entry_points (id, organization_id) on delete restrict,
  constraint attendance_events_idempotency_unique unique (employee_id, idempotency_key),
  constraint attendance_events_metadata_object check (jsonb_typeof(metadata) = 'object')
);

create index attendance_events_session_time_idx
on public.attendance_events (session_id, occurred_at, created_at);

create trigger attendance_sessions_set_updated_at before update on public.attendance_sessions
for each row execute function private.set_updated_at();
create trigger attendance_sessions_reject_delete before delete on public.attendance_sessions
for each row execute function private.reject_row_change();
create trigger attendance_events_reject_change before update or delete on public.attendance_events
for each row execute function private.reject_row_change();

alter table public.attendance_sessions enable row level security;
alter table public.attendance_events enable row level security;

create or replace function private.can_read_attendance_session(
  target_organization_id uuid,
  target_employee_id uuid,
  target_branch_id uuid,
  target_shift_assignment_id uuid
)
returns boolean language sql stable security definer set search_path = '' as $$
  select
    private.is_organization_owner(target_organization_id)
    or private.is_employee_self(target_employee_id)
    or private.has_manager_branch_scope(target_organization_id, target_branch_id)
    or exists (
      select 1 from public.shift_assignments shift
      where shift.id = target_shift_assignment_id
        and private.has_manager_branch_scope(target_organization_id, shift.branch_id)
    );
$$;

revoke all on function private.can_read_attendance_session(uuid, uuid, uuid, uuid) from public;
grant execute on function private.can_read_attendance_session(uuid, uuid, uuid, uuid) to authenticated;

create policy attendance_sessions_select_authorized on public.attendance_sessions
for select to authenticated using (
  (select private.can_read_attendance_session(organization_id, employee_id, branch_id, shift_assignment_id))
);

create policy attendance_events_select_authorized on public.attendance_events
for select to authenticated using (
  exists (
    select 1 from public.attendance_sessions session
    where session.id = session_id
      and (select private.can_read_attendance_session(
        session.organization_id, session.employee_id, session.branch_id, session.shift_assignment_id
      ))
  )
);

revoke all on table public.attendance_sessions from anon, authenticated;
revoke all on table public.attendance_events from anon, authenticated;
grant select on table public.attendance_sessions to authenticated;
grant select on table public.attendance_events to authenticated;

create or replace function public.resolve_attendance_qr_context(p_entry_point_id uuid)
returns table(
  organization_id uuid,
  employee_id uuid,
  branch_id uuid,
  security_version integer
)
language plpgsql security definer set search_path = '' as $$
begin
  return query
  select employee.organization_id, employee.id, entry.branch_id, entry.security_version
  from public.employees employee
  join public.organization_memberships membership
    on membership.id = employee.membership_id
    and membership.organization_id = employee.organization_id
  join public.qr_entry_points entry
    on entry.organization_id = employee.organization_id
  join public.branches branch on branch.id = entry.branch_id
  where membership.user_id = (select auth.uid())
    and membership.status = 'ACTIVE'
    and employee.status = 'ACTIVE'
    and entry.id = p_entry_point_id
    and entry.is_active
    and branch.is_active
    and exists (
      select 1 from public.employee_branch_assignments assignment
      where assignment.employee_id = employee.id
        and assignment.branch_id = entry.branch_id
        and assignment.start_date <= private.organization_local_date(employee.organization_id)
        and (assignment.end_date is null or assignment.end_date >= private.organization_local_date(employee.organization_id))
    );
end;
$$;

create or replace function private.attendance_employee_context()
returns table(organization_id uuid, employee_id uuid)
language sql stable security definer set search_path = '' as $$
  select employee.organization_id, employee.id
  from public.employees employee
  join public.organization_memberships membership
    on membership.id = employee.membership_id
    and membership.organization_id = employee.organization_id
  join public.organizations organization on organization.id = employee.organization_id
  where membership.user_id = (select auth.uid())
    and membership.status = 'ACTIVE'
    and employee.status = 'ACTIVE'
    and organization.is_active;
$$;

create or replace function private.assert_attendance_entry(
  target_employee_id uuid,
  target_organization_id uuid,
  target_entry_point_id uuid,
  target_security_version integer
)
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare target_branch_id uuid;
begin
  select entry.branch_id into target_branch_id
  from public.qr_entry_points entry
  join public.branches branch on branch.id = entry.branch_id
  where entry.id = target_entry_point_id
    and entry.organization_id = target_organization_id
    and entry.security_version = target_security_version
    and entry.is_active and branch.is_active;
  if target_branch_id is null or not exists (
    select 1 from public.employee_branch_assignments assignment
    where assignment.employee_id = target_employee_id
      and assignment.organization_id = target_organization_id
      and assignment.branch_id = target_branch_id
      and assignment.start_date <= private.organization_local_date(target_organization_id)
      and (assignment.end_date is null or assignment.end_date >= private.organization_local_date(target_organization_id))
  ) then
    raise exception using errcode = '42501', message = 'invalid entry point or branch assignment';
  end if;
  return target_branch_id;
end;
$$;

create or replace function private.previous_attendance_result(
  target_employee_id uuid,
  target_idempotency_key uuid
)
returns uuid language sql stable security definer set search_path = '' as $$
  select event.session_id from public.attendance_events event
  where event.employee_id = target_employee_id
    and event.idempotency_key = target_idempotency_key;
$$;

create or replace function public.attendance_check_in(
  p_entry_point_id uuid,
  p_security_version integer,
  p_idempotency_key uuid,
  p_confirm_unscheduled boolean
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  target_organization_id uuid;
  target_employee_id uuid;
  target_branch_id uuid;
  existing_session public.attendance_sessions%rowtype;
  previous_session_id uuid;
  matched_shift public.shift_assignments%rowtype;
  target_session_id uuid;
  target_now timestamptz := statement_timestamp();
  target_is_unscheduled boolean;
  target_late_seconds integer;
  target_late_beyond integer;
  target_tolerance integer;
  stale_at timestamptz;
begin
  select context.organization_id, context.employee_id
  into target_organization_id, target_employee_id
  from private.attendance_employee_context() context;
  if target_employee_id is null then
    raise exception using errcode = '42501', message = 'active employee required';
  end if;
  perform 1 from public.employees where id = target_employee_id for update;
  previous_session_id := private.previous_attendance_result(target_employee_id, p_idempotency_key);
  if previous_session_id is not null then return previous_session_id; end if;

  target_branch_id := private.assert_attendance_entry(
    target_employee_id, target_organization_id, p_entry_point_id, p_security_version
  );

  select * into existing_session from public.attendance_sessions session
  where session.employee_id = target_employee_id
    and session.state in ('WORKING', 'ON_BREAK')
  for update;
  if found then
    stale_at := case
      when existing_session.planned_end_at is not null then existing_session.planned_end_at + interval '2 hours'
      else existing_session.check_in_at + interval '16 hours'
    end;
    if target_now <= stale_at then
      raise exception using errcode = '23514', message = 'employee already has an active attendance session';
    end if;
    update public.attendance_sessions
    set state = 'MISSING_CHECKOUT', potential_missing_checkout = true
    where id = existing_session.id;
    insert into public.attendance_events (
      organization_id, employee_id, session_id, event_type, occurred_at,
      idempotency_key, metadata
    ) values (
      target_organization_id, target_employee_id, existing_session.id,
      'MISSING_CHECKOUT', target_now, gen_random_uuid(),
      jsonb_build_object('reason', 'STALE_SESSION_RESOLUTION')
    );
  end if;

  select shift.* into matched_shift
  from public.shift_assignments shift
  where shift.employee_id = target_employee_id
    and shift.status = 'SCHEDULED'
    and target_now >= shift.planned_start_at - interval '60 minutes'
    and target_now <= shift.planned_end_at
    and not exists (
      select 1 from public.attendance_sessions session
      where session.shift_assignment_id = shift.id
    )
  order by abs(extract(epoch from (target_now - shift.planned_start_at)))
  limit 1;

  target_is_unscheduled := not found;
  if target_is_unscheduled and not p_confirm_unscheduled then
    raise exception using errcode = 'P0003', message = 'unscheduled attendance confirmation required';
  end if;

  if not target_is_unscheduled then
    target_late_seconds := greatest(0, extract(epoch from (target_now - matched_shift.planned_start_at))::integer);
    target_tolerance := coalesce((matched_shift.plan_snapshot ->> 'lateToleranceMinutes')::integer, 0) * 60;
    target_late_beyond := greatest(0, target_late_seconds - target_tolerance);
  end if;

  insert into public.attendance_sessions (
    organization_id, employee_id, branch_id, shift_assignment_id, state,
    check_in_at, planned_start_at, planned_end_at, plan_snapshot,
    is_unscheduled, shift_branch_mismatch,
    late_deviation_seconds, late_beyond_tolerance_seconds
  ) values (
    target_organization_id, target_employee_id, target_branch_id,
    case when target_is_unscheduled then null else matched_shift.id end,
    'WORKING', target_now,
    case when target_is_unscheduled then null else matched_shift.planned_start_at end,
    case when target_is_unscheduled then null else matched_shift.planned_end_at end,
    case when target_is_unscheduled then null else matched_shift.plan_snapshot end,
    target_is_unscheduled,
    case when target_is_unscheduled then false else matched_shift.branch_id <> target_branch_id end,
    target_late_seconds, target_late_beyond
  ) returning id into target_session_id;

  insert into public.attendance_events (
    organization_id, employee_id, session_id, event_type, occurred_at,
    branch_id, entry_point_id, idempotency_key, metadata
  ) values (
    target_organization_id, target_employee_id, target_session_id, 'CHECK_IN', target_now,
    target_branch_id, p_entry_point_id, p_idempotency_key,
    jsonb_build_object('unscheduled', target_is_unscheduled)
  );
  return target_session_id;
end;
$$;

create or replace function public.attendance_break_start(p_idempotency_key uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare target_organization_id uuid; target_employee_id uuid; target_session public.attendance_sessions%rowtype; previous_id uuid; target_now timestamptz := statement_timestamp();
begin
  select context.organization_id, context.employee_id into target_organization_id, target_employee_id
  from private.attendance_employee_context() context;
  if target_employee_id is null then raise exception using errcode = '42501', message = 'active employee required'; end if;
  perform 1 from public.employees where id = target_employee_id for update;
  previous_id := private.previous_attendance_result(target_employee_id, p_idempotency_key);
  if previous_id is not null then return previous_id; end if;
  select * into target_session from public.attendance_sessions
  where employee_id = target_employee_id and state in ('WORKING', 'ON_BREAK') for update;
  if not found or target_session.state <> 'WORKING' then
    raise exception using errcode = '23514', message = 'break start requires WORKING state';
  end if;
  update public.attendance_sessions set state = 'ON_BREAK', current_break_started_at = target_now where id = target_session.id;
  insert into public.attendance_events (organization_id, employee_id, session_id, event_type, occurred_at, idempotency_key)
  values (target_organization_id, target_employee_id, target_session.id, 'BREAK_START', target_now, p_idempotency_key);
  return target_session.id;
end;
$$;

create or replace function public.attendance_break_end(p_idempotency_key uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare target_organization_id uuid; target_employee_id uuid; target_session public.attendance_sessions%rowtype; previous_id uuid; target_now timestamptz := statement_timestamp(); added_break integer; total_break integer; expected_break integer;
begin
  select context.organization_id, context.employee_id into target_organization_id, target_employee_id
  from private.attendance_employee_context() context;
  if target_employee_id is null then raise exception using errcode = '42501', message = 'active employee required'; end if;
  perform 1 from public.employees where id = target_employee_id for update;
  previous_id := private.previous_attendance_result(target_employee_id, p_idempotency_key);
  if previous_id is not null then return previous_id; end if;
  select * into target_session from public.attendance_sessions
  where employee_id = target_employee_id and state in ('WORKING', 'ON_BREAK') for update;
  if not found or target_session.state <> 'ON_BREAK' then
    raise exception using errcode = '23514', message = 'break end requires ON_BREAK state';
  end if;
  added_break := greatest(0, extract(epoch from (target_now - target_session.current_break_started_at))::integer);
  total_break := target_session.total_break_seconds + added_break;
  expected_break := coalesce((target_session.plan_snapshot ->> 'expectedBreakMinutes')::integer, 0) * 60;
  update public.attendance_sessions
  set state = 'WORKING', current_break_started_at = null,
      total_break_seconds = total_break,
      break_duration_exceeded = not target_session.is_unscheduled and total_break > expected_break
  where id = target_session.id;
  insert into public.attendance_events (organization_id, employee_id, session_id, event_type, occurred_at, idempotency_key, metadata)
  values (target_organization_id, target_employee_id, target_session.id, 'BREAK_END', target_now, p_idempotency_key, jsonb_build_object('breakSeconds', added_break));
  return target_session.id;
end;
$$;

create or replace function public.attendance_check_out(
  p_entry_point_id uuid,
  p_security_version integer,
  p_idempotency_key uuid
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare target_organization_id uuid; target_employee_id uuid; target_checkout_branch_id uuid; target_session public.attendance_sessions%rowtype; previous_id uuid; target_now timestamptz := statement_timestamp(); early_seconds integer; early_beyond integer; tolerance integer; work_seconds integer;
begin
  select context.organization_id, context.employee_id into target_organization_id, target_employee_id
  from private.attendance_employee_context() context;
  if target_employee_id is null then raise exception using errcode = '42501', message = 'active employee required'; end if;
  perform 1 from public.employees where id = target_employee_id for update;
  previous_id := private.previous_attendance_result(target_employee_id, p_idempotency_key);
  if previous_id is not null then return previous_id; end if;
  target_checkout_branch_id := private.assert_attendance_entry(target_employee_id, target_organization_id, p_entry_point_id, p_security_version);
  select * into target_session from public.attendance_sessions
  where employee_id = target_employee_id and state in ('WORKING', 'ON_BREAK') for update;
  if not found or target_session.state <> 'WORKING' then
    raise exception using errcode = '23514', message = 'check-out requires WORKING state';
  end if;
  if not target_session.is_unscheduled then
    early_seconds := greatest(0, extract(epoch from (target_session.planned_end_at - target_now))::integer);
    tolerance := coalesce((target_session.plan_snapshot ->> 'earlyDepartureToleranceMinutes')::integer, 0) * 60;
    early_beyond := greatest(0, early_seconds - tolerance);
  end if;
  work_seconds := greatest(0, extract(epoch from (target_now - target_session.check_in_at))::integer - target_session.total_break_seconds);
  update public.attendance_sessions
  set state = 'CHECKED_OUT', check_out_at = target_now,
      net_work_seconds = work_seconds,
      checkout_branch_mismatch = target_checkout_branch_id <> target_session.branch_id,
      potential_missing_checkout = false,
      early_departure_deviation_seconds = early_seconds,
      early_departure_beyond_tolerance_seconds = early_beyond
  where id = target_session.id;
  insert into public.attendance_events (
    organization_id, employee_id, session_id, event_type, occurred_at,
    branch_id, entry_point_id, idempotency_key
  ) values (
    target_organization_id, target_employee_id, target_session.id, 'CHECK_OUT', target_now,
    target_checkout_branch_id, p_entry_point_id, p_idempotency_key
  );
  return target_session.id;
end;
$$;

create or replace function public.detect_potential_missing_checkouts()
returns integer language plpgsql security definer set search_path = '' as $$
declare affected integer;
begin
  update public.attendance_sessions session
  set potential_missing_checkout = true
  where session.state in ('WORKING', 'ON_BREAK')
    and not session.potential_missing_checkout
    and statement_timestamp() > case
      when session.planned_end_at is not null then session.planned_end_at + interval '2 hours'
      else session.check_in_at + interval '16 hours'
    end;
  get diagnostics affected = row_count;
  return affected;
end;
$$;

revoke all on function public.resolve_attendance_qr_context(uuid) from public;
revoke all on function public.attendance_check_in(uuid, integer, uuid, boolean) from public;
revoke all on function public.attendance_break_start(uuid) from public;
revoke all on function public.attendance_break_end(uuid) from public;
revoke all on function public.attendance_check_out(uuid, integer, uuid) from public;
revoke all on function public.detect_potential_missing_checkouts() from public;
grant execute on function public.resolve_attendance_qr_context(uuid) to authenticated;
grant execute on function public.attendance_check_in(uuid, integer, uuid, boolean) to authenticated;
grant execute on function public.attendance_break_start(uuid) to authenticated;
grant execute on function public.attendance_break_end(uuid) to authenticated;
grant execute on function public.attendance_check_out(uuid, integer, uuid) to authenticated;
grant execute on function public.detect_potential_missing_checkouts() to service_role;
