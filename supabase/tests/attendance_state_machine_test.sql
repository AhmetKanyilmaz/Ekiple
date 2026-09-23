begin;

create extension if not exists pgtap with schema extensions;
select plan(37);

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at)
values
  ('71000000-0000-4000-8000-000000000001', 'owner-att@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('71000000-0000-4000-8000-000000000002', 'manager-att@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('71000000-0000-4000-8000-000000000003', 'employee-att1@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('71000000-0000-4000-8000-000000000004', 'employee-att2@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('71000000-0000-4000-8000-000000000005', 'employee-att3@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('71000000-0000-4000-8000-000000000006', 'inactive-att@test.invalid', '{}'::jsonb, statement_timestamp());

insert into public.organizations (id, name, created_by)
values ('72000000-0000-4000-8000-000000000001', 'Attendance Org', '71000000-0000-4000-8000-000000000001');

insert into public.organization_memberships (id, organization_id, user_id, role, status, activated_at)
values
  ('73000000-0000-4000-8000-000000000001', '72000000-0000-4000-8000-000000000001', '71000000-0000-4000-8000-000000000001', 'OWNER', 'ACTIVE', statement_timestamp()),
  ('73000000-0000-4000-8000-000000000002', '72000000-0000-4000-8000-000000000001', '71000000-0000-4000-8000-000000000002', 'MANAGER', 'ACTIVE', statement_timestamp()),
  ('73000000-0000-4000-8000-000000000003', '72000000-0000-4000-8000-000000000001', '71000000-0000-4000-8000-000000000003', 'EMPLOYEE', 'ACTIVE', statement_timestamp()),
  ('73000000-0000-4000-8000-000000000004', '72000000-0000-4000-8000-000000000001', '71000000-0000-4000-8000-000000000004', 'EMPLOYEE', 'ACTIVE', statement_timestamp()),
  ('73000000-0000-4000-8000-000000000005', '72000000-0000-4000-8000-000000000001', '71000000-0000-4000-8000-000000000005', 'EMPLOYEE', 'ACTIVE', statement_timestamp()),
  ('73000000-0000-4000-8000-000000000006', '72000000-0000-4000-8000-000000000001', '71000000-0000-4000-8000-000000000006', 'EMPLOYEE', 'ACTIVE', statement_timestamp());

insert into public.branches (id, organization_id, name, created_by)
values
  ('74000000-0000-4000-8000-000000000001', '72000000-0000-4000-8000-000000000001', 'Planlanan Şube', '71000000-0000-4000-8000-000000000001'),
  ('74000000-0000-4000-8000-000000000002', '72000000-0000-4000-8000-000000000001', 'Gerçek Şube', '71000000-0000-4000-8000-000000000001');

insert into public.manager_branch_assignments (organization_id, manager_membership_id, branch_id, start_date, created_by)
values ('72000000-0000-4000-8000-000000000001', '73000000-0000-4000-8000-000000000002', '74000000-0000-4000-8000-000000000001', '2026-01-01', '71000000-0000-4000-8000-000000000001');

insert into public.employees (id, organization_id, membership_id, full_name, employee_number, employment_start_date, status, deactivated_at, created_by)
values
  ('75000000-0000-4000-8000-000000000001', '72000000-0000-4000-8000-000000000001', '73000000-0000-4000-8000-000000000003', 'Attendance One', 'A-001', '2026-01-01', 'ACTIVE', null, '71000000-0000-4000-8000-000000000001'),
  ('75000000-0000-4000-8000-000000000002', '72000000-0000-4000-8000-000000000001', '73000000-0000-4000-8000-000000000004', 'Attendance Two', 'A-002', '2026-01-01', 'ACTIVE', null, '71000000-0000-4000-8000-000000000001'),
  ('75000000-0000-4000-8000-000000000003', '72000000-0000-4000-8000-000000000001', '73000000-0000-4000-8000-000000000005', 'Attendance Three', 'A-003', '2026-01-01', 'ACTIVE', null, '71000000-0000-4000-8000-000000000001'),
  ('75000000-0000-4000-8000-000000000004', '72000000-0000-4000-8000-000000000001', '73000000-0000-4000-8000-000000000006', 'Inactive Employee', 'A-004', '2026-01-01', 'INACTIVE', statement_timestamp(), '71000000-0000-4000-8000-000000000001');

insert into public.employee_branch_assignments (organization_id, employee_id, branch_id, assignment_type, start_date, created_by)
values
  ('72000000-0000-4000-8000-000000000001', '75000000-0000-4000-8000-000000000001', '74000000-0000-4000-8000-000000000001', 'PRIMARY', '2026-01-01', '71000000-0000-4000-8000-000000000001'),
  ('72000000-0000-4000-8000-000000000001', '75000000-0000-4000-8000-000000000001', '74000000-0000-4000-8000-000000000002', 'SUPPORT', '2026-01-01', '71000000-0000-4000-8000-000000000001'),
  ('72000000-0000-4000-8000-000000000001', '75000000-0000-4000-8000-000000000002', '74000000-0000-4000-8000-000000000001', 'PRIMARY', '2026-01-01', '71000000-0000-4000-8000-000000000001'),
  ('72000000-0000-4000-8000-000000000001', '75000000-0000-4000-8000-000000000003', '74000000-0000-4000-8000-000000000001', 'PRIMARY', '2026-01-01', '71000000-0000-4000-8000-000000000001'),
  ('72000000-0000-4000-8000-000000000001', '75000000-0000-4000-8000-000000000004', '74000000-0000-4000-8000-000000000001', 'PRIMARY', '2026-01-01', '71000000-0000-4000-8000-000000000001');

insert into public.qr_entry_points (id, organization_id, branch_id, name, created_by)
values
  ('76000000-0000-4000-8000-000000000001', '72000000-0000-4000-8000-000000000001', '74000000-0000-4000-8000-000000000001', 'Planlanan Giriş', '71000000-0000-4000-8000-000000000001'),
  ('76000000-0000-4000-8000-000000000002', '72000000-0000-4000-8000-000000000001', '74000000-0000-4000-8000-000000000002', 'Gerçek Giriş', '71000000-0000-4000-8000-000000000001');

insert into public.shift_assignments (
  id, organization_id, employee_id, branch_id, planned_local_date,
  planned_start_at, planned_end_at, plan_snapshot, created_by
) values (
  '77000000-0000-4000-8000-000000000001',
  '72000000-0000-4000-8000-000000000001',
  '75000000-0000-4000-8000-000000000001',
  '74000000-0000-4000-8000-000000000001',
  private.organization_local_date('72000000-0000-4000-8000-000000000001'),
  statement_timestamp() - interval '10 minutes',
  statement_timestamp() + interval '8 hours',
  '{"name":"Test Vardiyası","startTime":"09:00:00","endTime":"18:00:00","isOvernight":false,"expectedBreakMinutes":0,"lateToleranceMinutes":5,"earlyDepartureToleranceMinutes":5,"timezone":"Europe/Istanbul","ruleVersion":1}'::jsonb,
  '71000000-0000-4000-8000-000000000001'
);

select has_table('public', 'attendance_sessions', 'attendance sessions table exists');
select has_table('public', 'attendance_events', 'attendance events table exists');

set local role authenticated;
set local request.jwt.claim.sub = '71000000-0000-4000-8000-000000000003';

select is(
  (select branch_id from public.resolve_attendance_qr_context('76000000-0000-4000-8000-000000000002')),
  '74000000-0000-4000-8000-000000000002'::uuid,
  'QR context resolves employee and an actively assigned branch'
);

select lives_ok(
  $$select public.attendance_check_in(
    '76000000-0000-4000-8000-000000000002', 1,
    '78000000-0000-4000-8000-000000000001', false
  )$$,
  'employee checks in against a matching planned shift'
);

select is((select state::text from public.attendance_sessions), 'WORKING', 'check-in transitions to WORKING');
select is((select is_unscheduled from public.attendance_sessions), false, 'matching shift creates planned attendance');
select is((select shift_branch_mismatch from public.attendance_sessions), true, 'actual and planned branch mismatch is persisted');

select lives_ok(
  $$select public.attendance_check_in(
    '76000000-0000-4000-8000-000000000002', 1,
    '78000000-0000-4000-8000-000000000001', false
  )$$,
  'same idempotency key returns the existing result'
);

select is((select count(*) from public.attendance_events where event_type = 'CHECK_IN'), 1::bigint, 'idempotent retry does not create a second event');

select lives_ok(
  $$select public.attendance_break_start('78000000-0000-4000-8000-000000000002')$$,
  'WORKING can transition to ON_BREAK'
);
select is((select state::text from public.attendance_sessions), 'ON_BREAK', 'break start projects ON_BREAK state');

select throws_ok(
  $$select public.attendance_break_start('78000000-0000-4000-8000-000000000003')$$,
  '23514', null,
  'second break start while ON_BREAK is rejected'
);

select throws_ok(
  $$select public.attendance_check_out(
    '76000000-0000-4000-8000-000000000001', 1,
    '78000000-0000-4000-8000-000000000004'
  )$$,
  '23514', null,
  'check-out while ON_BREAK is rejected'
);

select lives_ok(
  $$select public.attendance_break_end('78000000-0000-4000-8000-000000000005')$$,
  'ON_BREAK can transition back to WORKING'
);
select is((select state::text from public.attendance_sessions), 'WORKING', 'break end projects WORKING state');
select lives_ok($$select public.attendance_break_start('78000000-0000-4000-8000-000000000006')$$, 'second sequential break can start');
select lives_ok($$select public.attendance_break_end('78000000-0000-4000-8000-000000000007')$$, 'second sequential break can end');

select lives_ok(
  $$select public.attendance_check_out(
    '76000000-0000-4000-8000-000000000001', 1,
    '78000000-0000-4000-8000-000000000008'
  )$$,
  'WORKING can transition to CHECKED_OUT with valid QR'
);
select is((select state::text from public.attendance_sessions), 'CHECKED_OUT', 'check-out creates terminal state');
select is((select checkout_branch_mismatch from public.attendance_sessions), true, 'different authorized check-out branch is recorded');
select ok((select net_work_seconds is not null from public.attendance_sessions), 'check-out materializes net work duration');

select lives_ok(
  $$select public.attendance_check_out(
    '76000000-0000-4000-8000-000000000001', 1,
    '78000000-0000-4000-8000-000000000008'
  )$$,
  'check-out retry with same idempotency key is safe'
);
select is((select count(*) from public.attendance_events), 6::bigint, 'normal flow has one immutable event per transition');
select throws_ok(
  $$select public.attendance_break_start('78000000-0000-4000-8000-000000000012')$$,
  '23514', null, 'CHECKED_OUT cannot transition to BREAK_START'
);

set local request.jwt.claim.sub = '71000000-0000-4000-8000-000000000004';

select throws_ok(
  $$select public.attendance_break_start('78000000-0000-4000-8000-000000000013')$$,
  '23514', null, 'NOT_CHECKED_IN cannot transition to BREAK_START'
);
select throws_ok(
  $$select public.attendance_break_end('78000000-0000-4000-8000-000000000014')$$,
  '23514', null, 'NOT_CHECKED_IN cannot transition to BREAK_END'
);
select throws_ok(
  $$select public.attendance_check_out(
    '76000000-0000-4000-8000-000000000001', 1,
    '78000000-0000-4000-8000-000000000015'
  )$$,
  '23514', null, 'NOT_CHECKED_IN cannot transition to CHECK_OUT'
);

select throws_ok(
  $$select public.attendance_check_in(
    '76000000-0000-4000-8000-000000000001', 1,
    '78000000-0000-4000-8000-000000000009', false
  )$$,
  'P0003', null,
  'shiftless check-in requires explicit unscheduled confirmation'
);

select lives_ok(
  $$select public.attendance_check_in(
    '76000000-0000-4000-8000-000000000001', 1,
    '78000000-0000-4000-8000-000000000010', true
  )$$,
  'confirmed unscheduled check-in is allowed'
);
select is((select is_unscheduled from public.attendance_sessions where employee_id = '75000000-0000-4000-8000-000000000002'), true, 'unscheduled work is explicitly marked');

set local request.jwt.claim.sub = '71000000-0000-4000-8000-000000000006';
select is((select count(*) from public.resolve_attendance_qr_context('76000000-0000-4000-8000-000000000001')), 0::bigint, 'inactive employee receives no QR attendance context');

reset role;

insert into public.attendance_sessions (
  organization_id, employee_id, branch_id, state, check_in_at, is_unscheduled
) values (
  '72000000-0000-4000-8000-000000000001', '75000000-0000-4000-8000-000000000003',
  '74000000-0000-4000-8000-000000000001', 'WORKING', statement_timestamp() - interval '17 hours', true
);

select is(public.detect_potential_missing_checkouts(), 1, 'scheduled detector marks stale open sessions');

set local role authenticated;
set local request.jwt.claim.sub = '71000000-0000-4000-8000-000000000005';

select lives_ok(
  $$select public.attendance_check_in(
    '76000000-0000-4000-8000-000000000001', 1,
    '78000000-0000-4000-8000-000000000011', true
  )$$,
  'new check-in resolves a stale session and starts a new one atomically'
);
select is((select count(*) from public.attendance_sessions where employee_id = '75000000-0000-4000-8000-000000000003' and state = 'MISSING_CHECKOUT'), 1::bigint, 'stale session closes without a fake checkout timestamp');

reset role;

select throws_ok($$update public.attendance_events set event_type = 'CHECK_OUT'$$, 'P0001', null, 'attendance events are immutable');
select throws_ok($$delete from public.attendance_sessions$$, 'P0001', null, 'attendance sessions cannot be deleted');

set local role authenticated;
set local request.jwt.claim.sub = '71000000-0000-4000-8000-000000000002';
select is((select count(*) from public.attendance_sessions where shift_branch_mismatch), 1::bigint, 'planned branch manager can see a branch-mismatch session');

select * from finish();
rollback;
