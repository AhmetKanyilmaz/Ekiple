create extension if not exists pgtap with schema extensions;
create extension if not exists dblink with schema extensions;

select plan(12);

drop function if exists public.test_hold_shift_attendance(uuid, uuid);
drop function if exists public.test_hold_shift_cancellation(uuid);

set session_replication_role = replica;
delete from public.attendance_sessions
where organization_id = 'e2000000-0000-4000-8000-000000000001';
delete from public.shift_assignments
where organization_id = 'e2000000-0000-4000-8000-000000000001';
delete from public.employees
where organization_id = 'e2000000-0000-4000-8000-000000000001';
delete from public.branches
where organization_id = 'e2000000-0000-4000-8000-000000000001';
delete from public.organization_memberships
where organization_id = 'e2000000-0000-4000-8000-000000000001';
delete from public.audit_logs
where organization_id = 'e2000000-0000-4000-8000-000000000001';
delete from public.organizations
where id = 'e2000000-0000-4000-8000-000000000001';
delete from auth.users
where id = 'e1000000-0000-4000-8000-000000000001';
set session_replication_role = origin;

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at)
values (
  'e1000000-0000-4000-8000-000000000001',
  'shift-race@test.invalid', '{}'::jsonb, statement_timestamp()
);

insert into public.organizations (id, name, created_by)
values (
  'e2000000-0000-4000-8000-000000000001', 'Shift Race Org',
  'e1000000-0000-4000-8000-000000000001'
);

insert into public.organization_memberships (
  id, organization_id, user_id, role, status, activated_at
) values (
  'e3000000-0000-4000-8000-000000000001',
  'e2000000-0000-4000-8000-000000000001',
  'e1000000-0000-4000-8000-000000000001',
  'OWNER', 'ACTIVE', statement_timestamp()
);

insert into public.branches (id, organization_id, name, created_by)
values (
  'e4000000-0000-4000-8000-000000000001',
  'e2000000-0000-4000-8000-000000000001', 'Shift Race Branch',
  'e1000000-0000-4000-8000-000000000001'
);

insert into public.employees (
  id, organization_id, full_name, employee_number,
  employment_start_date, created_by
) values
  (
    'e5000000-0000-4000-8000-000000000001',
    'e2000000-0000-4000-8000-000000000001',
    'Race Employee 1', 'SHIFT-RACE-001', '2035-01-01',
    'e1000000-0000-4000-8000-000000000001'
  ),
  (
    'e5000000-0000-4000-8000-000000000002',
    'e2000000-0000-4000-8000-000000000001',
    'Race Employee 2', 'SHIFT-RACE-002', '2035-01-01',
    'e1000000-0000-4000-8000-000000000001'
  ),
  (
    'e5000000-0000-4000-8000-000000000003',
    'e2000000-0000-4000-8000-000000000001',
    'Race Employee 3', 'SHIFT-RACE-003', '2035-01-01',
    'e1000000-0000-4000-8000-000000000001'
  );

insert into public.shift_assignments (
  id, organization_id, employee_id, branch_id, planned_local_date,
  planned_start_at, planned_end_at, plan_snapshot, created_by
) values
  (
    'e6000000-0000-4000-8000-000000000001',
    'e2000000-0000-4000-8000-000000000001',
    'e5000000-0000-4000-8000-000000000002',
    'e4000000-0000-4000-8000-000000000001',
    '2035-08-10', '2035-08-10 09:00:00+03', '2035-08-10 17:00:00+03',
    '{"name":"Race Shift 1"}'::jsonb,
    'e1000000-0000-4000-8000-000000000001'
  ),
  (
    'e6000000-0000-4000-8000-000000000002',
    'e2000000-0000-4000-8000-000000000001',
    'e5000000-0000-4000-8000-000000000003',
    'e4000000-0000-4000-8000-000000000001',
    '2035-08-11', '2035-08-11 09:00:00+03', '2035-08-11 17:00:00+03',
    '{"name":"Race Shift 2"}'::jsonb,
    'e1000000-0000-4000-8000-000000000001'
  ),
  (
    'e6000000-0000-4000-8000-000000000003',
    'e2000000-0000-4000-8000-000000000001',
    'e5000000-0000-4000-8000-000000000001',
    'e4000000-0000-4000-8000-000000000001',
    '2035-08-12', '2035-08-12 09:00:00+03', '2035-08-12 17:00:00+03',
    '{"name":"Race Shift 3"}'::jsonb,
    'e1000000-0000-4000-8000-000000000001'
  );

create function public.test_hold_shift_attendance(p_shift_id uuid, p_session_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  insert into public.attendance_sessions (
    id, organization_id, employee_id, branch_id, shift_assignment_id, state,
    check_in_at, planned_start_at, planned_end_at, plan_snapshot, is_unscheduled
  )
  select
    p_session_id, organization_id, employee_id, branch_id, id, 'WORKING',
    planned_start_at, planned_start_at, planned_end_at, plan_snapshot, false
  from public.shift_assignments
  where id = p_shift_id;
  perform pg_catalog.pg_sleep(1.5);
end;
$$;

create function public.test_hold_shift_cancellation(p_shift_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform set_config(
    'request.jwt.claim.sub',
    'e1000000-0000-4000-8000-000000000001',
    true
  );
  perform public.cancel_shift_assignment(p_shift_id);
  perform pg_catalog.pg_sleep(1.5);
end;
$$;

select extensions.dblink_connect(
  'shift_race',
  format('host=%s port=%s dbname=%L user=postgres password=postgres', inet_server_addr(), inet_server_port(), current_database())
);

select is(
  extensions.dblink_send_query(
    'shift_race',
    $$select public.test_hold_shift_attendance(
      'e6000000-0000-4000-8000-000000000001',
      'e7000000-0000-4000-8000-000000000001'
    )$$
  ),
  1,
  'attendance-first race starts'
);
select pg_catalog.pg_sleep(0.25);
select is(extensions.dblink_is_busy('shift_race'), 1, 'attendance insert remains in flight');

set role authenticated;
select set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000001', false);
select throws_ok(
  $$select public.cancel_shift_assignment('e6000000-0000-4000-8000-000000000001')$$,
  '23514', 'shift with attendance cannot be cancelled',
  'attendance-first race rejects RPC cancellation'
);
reset role;

select is(extensions.dblink_is_busy('shift_race'), 0, 'RPC cancellation waits for attendance commit');
select * from extensions.dblink_get_result('shift_race') as result(value text);
select extensions.dblink_disconnect('shift_race');

select extensions.dblink_connect(
  'shift_race_cancel',
  format('host=%s port=%s dbname=%L user=postgres password=postgres', inet_server_addr(), inet_server_port(), current_database())
);

select is(
  extensions.dblink_send_query(
    'shift_race_cancel',
    $$select public.test_hold_shift_cancellation(
      'e6000000-0000-4000-8000-000000000002'
    )$$
  ),
  1,
  'cancellation-first race starts'
);
select pg_catalog.pg_sleep(0.25);
select is(extensions.dblink_is_busy('shift_race_cancel'), 1, 'cancellation remains in flight');

select throws_ok(
  $$insert into public.attendance_sessions (
      id, organization_id, employee_id, branch_id, shift_assignment_id, state,
      check_in_at, planned_start_at, planned_end_at, plan_snapshot, is_unscheduled
    )
    select
      'e7000000-0000-4000-8000-000000000002', organization_id, employee_id,
      branch_id, id, 'WORKING', planned_start_at, planned_start_at,
      planned_end_at, plan_snapshot, false
    from public.shift_assignments
    where id = 'e6000000-0000-4000-8000-000000000002'$$,
  '23514', 'attendance cannot reference a cancelled shift',
  'cancellation-first race rejects attendance insertion'
);

select is(extensions.dblink_is_busy('shift_race_cancel'), 0, 'attendance insertion waits for cancellation commit');
select * from extensions.dblink_get_result('shift_race_cancel') as result(value text);
select extensions.dblink_disconnect('shift_race_cancel');

select extensions.dblink_connect(
  'shift_race_direct',
  format('host=%s port=%s dbname=%L user=postgres password=postgres', inet_server_addr(), inet_server_port(), current_database())
);

select is(
  extensions.dblink_send_query(
    'shift_race_direct',
    $$select public.test_hold_shift_attendance(
      'e6000000-0000-4000-8000-000000000003',
      'e7000000-0000-4000-8000-000000000003'
    )$$
  ),
  1,
  'direct-update race starts'
);
select pg_catalog.pg_sleep(0.25);
select is(extensions.dblink_is_busy('shift_race_direct'), 1, 'direct-update attendance remains in flight');

select throws_ok(
  $$update public.shift_assignments
    set status = 'CANCELLED',
        cancelled_at = statement_timestamp(),
        cancelled_by = 'e1000000-0000-4000-8000-000000000001'
    where id = 'e6000000-0000-4000-8000-000000000003'$$,
  '23514', 'shift with attendance cannot be cancelled',
  'direct cancellation waits for attendance and is rejected by the trigger'
);

select is(extensions.dblink_is_busy('shift_race_direct'), 0, 'direct cancellation does not corrupt in-flight attendance');
select * from extensions.dblink_get_result('shift_race_direct') as result(value text);
select extensions.dblink_disconnect('shift_race_direct');

set session_replication_role = replica;
delete from public.attendance_sessions
where organization_id = 'e2000000-0000-4000-8000-000000000001';
delete from public.shift_assignments
where organization_id = 'e2000000-0000-4000-8000-000000000001';
delete from public.employees
where organization_id = 'e2000000-0000-4000-8000-000000000001';
delete from public.branches
where organization_id = 'e2000000-0000-4000-8000-000000000001';
delete from public.organization_memberships
where organization_id = 'e2000000-0000-4000-8000-000000000001';
delete from public.audit_logs
where organization_id = 'e2000000-0000-4000-8000-000000000001';
delete from public.organizations
where id = 'e2000000-0000-4000-8000-000000000001';
delete from auth.users
where id = 'e1000000-0000-4000-8000-000000000001';
set session_replication_role = origin;

drop function public.test_hold_shift_attendance(uuid, uuid);
drop function public.test_hold_shift_cancellation(uuid);

select * from finish();
