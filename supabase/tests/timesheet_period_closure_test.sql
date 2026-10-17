begin;

create extension if not exists pgtap with schema extensions;
select plan(57);

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('c1000000-0000-4000-8000-000000000001', 'owner-timesheet@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('c1000000-0000-4000-8000-000000000002', 'manager-timesheet@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('c1000000-0000-4000-8000-000000000003', 'other-manager-timesheet@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('c1000000-0000-4000-8000-000000000004', 'employee-timesheet@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('c1000000-0000-4000-8000-000000000005', 'other-owner-timesheet@test.invalid', '{}'::jsonb, statement_timestamp());

insert into public.organizations (id, name, created_by) values
  ('c2000000-0000-4000-8000-000000000001', 'Timesheet Org', 'c1000000-0000-4000-8000-000000000001'),
  ('c2000000-0000-4000-8000-000000000002', 'Other Timesheet Org', 'c1000000-0000-4000-8000-000000000005');

insert into public.organization_memberships (id, organization_id, user_id, role, status, activated_at) values
  ('c3000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', 'OWNER', 'ACTIVE', statement_timestamp()),
  ('c3000000-0000-4000-8000-000000000002', 'c2000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000002', 'MANAGER', 'ACTIVE', statement_timestamp()),
  ('c3000000-0000-4000-8000-000000000003', 'c2000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000003', 'MANAGER', 'ACTIVE', statement_timestamp()),
  ('c3000000-0000-4000-8000-000000000004', 'c2000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000004', 'EMPLOYEE', 'ACTIVE', statement_timestamp()),
  ('c3000000-0000-4000-8000-000000000005', 'c2000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-000000000005', 'OWNER', 'ACTIVE', statement_timestamp());

insert into public.branches (id, organization_id, name, created_by) values
  ('c4000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000001', 'Timesheet Branch', 'c1000000-0000-4000-8000-000000000001'),
  ('c4000000-0000-4000-8000-000000000002', 'c2000000-0000-4000-8000-000000000001', 'Other Branch', 'c1000000-0000-4000-8000-000000000001'),
  ('c4000000-0000-4000-8000-000000000003', 'c2000000-0000-4000-8000-000000000002', 'Cross Tenant Branch', 'c1000000-0000-4000-8000-000000000005');

insert into public.manager_branch_assignments (organization_id, manager_membership_id, branch_id, start_date, created_by) values
  ('c2000000-0000-4000-8000-000000000001', 'c3000000-0000-4000-8000-000000000002', 'c4000000-0000-4000-8000-000000000001', current_date - 1, 'c1000000-0000-4000-8000-000000000001'),
  ('c2000000-0000-4000-8000-000000000001', 'c3000000-0000-4000-8000-000000000003', 'c4000000-0000-4000-8000-000000000002', current_date - 1, 'c1000000-0000-4000-8000-000000000001');

insert into public.employees (id, organization_id, membership_id, full_name, employee_number, employment_start_date, created_by) values
  ('c5000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000001', 'c3000000-0000-4000-8000-000000000004', 'Timesheet Employee', 'TS-001', '2026-01-01', 'c1000000-0000-4000-8000-000000000001');

insert into public.employee_branch_assignments (organization_id, employee_id, branch_id, assignment_type, start_date, created_by) values
  ('c2000000-0000-4000-8000-000000000001', 'c5000000-0000-4000-8000-000000000001', 'c4000000-0000-4000-8000-000000000001', 'PRIMARY', '2026-01-01', 'c1000000-0000-4000-8000-000000000001');

select has_table('public', 'timesheet_periods', 'timesheet periods table exists');
select has_table('public', 'timesheet_snapshots', 'timesheet snapshots table exists');
select enum_has_labels('public', 'timesheet_period_status', array['OPEN', 'CLOSED'], 'period status is explicit');

insert into public.timesheet_periods (
  id, organization_id, branch_id, period_month, status, current_version, created_by
) values
  ('c6000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000001', 'c4000000-0000-4000-8000-000000000001', '2026-10-01', 'CLOSED', 1, 'c1000000-0000-4000-8000-000000000001'),
  ('c6000000-0000-4000-8000-000000000002', 'c2000000-0000-4000-8000-000000000002', 'c4000000-0000-4000-8000-000000000003', '2026-10-01', 'OPEN', 0, 'c1000000-0000-4000-8000-000000000005');

insert into public.timesheet_snapshots (
  organization_id, period_id, version, employee_id, summary, content_hash, created_by
) values (
  'c2000000-0000-4000-8000-000000000001', 'c6000000-0000-4000-8000-000000000001', 1,
  'c5000000-0000-4000-8000-000000000001', '{"workedSeconds":28800}'::jsonb, repeat('a', 64),
  'c1000000-0000-4000-8000-000000000001'
);

insert into public.attendance_sessions (
  id, organization_id, employee_id, branch_id, state, check_in_at, check_out_at,
  total_break_seconds, net_work_seconds, is_unscheduled
) values
  ('c7000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000001', 'c5000000-0000-4000-8000-000000000001', 'c4000000-0000-4000-8000-000000000001', 'CHECKED_OUT', '2026-09-30 23:30:00+03', '2026-10-01 07:30:00+03', 1800, 27000, true),
  ('c7000000-0000-4000-8000-000000000002', 'c2000000-0000-4000-8000-000000000001', 'c5000000-0000-4000-8000-000000000001', 'c4000000-0000-4000-8000-000000000001', 'MISSING_CHECKOUT', '2026-11-10 09:00:00+03', null, 0, null, true);

insert into public.shift_assignments (
  id, organization_id, employee_id, branch_id, planned_local_date,
  planned_start_at, planned_end_at, plan_snapshot, created_by
) values (
  'c7100000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000001',
  'c5000000-0000-4000-8000-000000000001', 'c4000000-0000-4000-8000-000000000001',
  '2026-09-15', '2026-09-15 09:00:00+03', '2026-09-15 17:00:00+03',
  '{"name":"Day","expectedBreakMinutes":30,"lateToleranceMinutes":5,"earlyDepartureToleranceMinutes":5}'::jsonb,
  'c1000000-0000-4000-8000-000000000001'
);

insert into public.correction_requests (
  organization_id, employee_id, request_type, attendance_session_id,
  requested_check_out_at, reason, submitted_by
) values (
  'c2000000-0000-4000-8000-000000000001', 'c5000000-0000-4000-8000-000000000001',
  'MISSING_CHECKOUT', 'c7000000-0000-4000-8000-000000000002',
  '2026-11-10 17:00:00+03', 'Çıkış saatim eksik', 'c1000000-0000-4000-8000-000000000004'
);

insert into public.leave_requests (
  organization_id, employee_id, branch_id, leave_type, start_date, end_date,
  reason, submitted_by
) values (
  'c2000000-0000-4000-8000-000000000001', 'c5000000-0000-4000-8000-000000000001',
  'c4000000-0000-4000-8000-000000000001', 'ANNUAL', '2026-11-20', '2026-11-20',
  'Aile ziyareti', 'c1000000-0000-4000-8000-000000000004'
);

insert into public.leave_requests (
  organization_id, employee_id, branch_id, leave_type, start_date, end_date,
  reason, status, submitted_by, reviewed_by, reviewed_at
) values (
  'c2000000-0000-4000-8000-000000000001', 'c5000000-0000-4000-8000-000000000001',
  'c4000000-0000-4000-8000-000000000001', 'ANNUAL', '2026-09-20', '2026-09-20',
  'Onaylı yıllık izin', 'APPROVED', 'c1000000-0000-4000-8000-000000000004',
  'c1000000-0000-4000-8000-000000000001', '2026-09-01 09:00:00+03'
);

set local role authenticated;
set local request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000001';
select is((select count(*) from public.timesheet_periods), 1::bigint, 'owner sees own organization period');
select is((select count(*) from public.timesheet_snapshots), 1::bigint, 'owner sees own organization snapshot');

reset role;
set local role authenticated;
set local request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000002';
select is((select count(*) from public.timesheet_periods), 1::bigint, 'assigned manager sees branch period');
select is((select count(*) from public.timesheet_snapshots), 1::bigint, 'assigned manager sees branch snapshot');

reset role;
set local role authenticated;
set local request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000003';
select is((select count(*) from public.timesheet_periods), 0::bigint, 'unassigned manager cannot see period');

reset role;
set local role authenticated;
set local request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000004';
select is((select count(*) from public.timesheet_periods), 0::bigint, 'employee cannot see period');

reset role;
set local role authenticated;
set local request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000005';
select is((select count(*) from public.timesheet_periods), 1::bigint, 'cross-tenant owner sees only own period');
select is((select count(*) from public.timesheet_snapshots), 0::bigint, 'cross-tenant owner cannot see snapshot');

reset role;
select throws_ok(
  $$update public.timesheet_snapshots set summary = '{"workedSeconds":0}'::jsonb$$,
  'P0001', null, 'snapshot rows are immutable'
);
select throws_ok(
  $$delete from public.timesheet_snapshots$$,
  'P0001', null, 'snapshot rows cannot be deleted'
);
select throws_ok(
  $$insert into public.timesheet_periods (organization_id, branch_id, period_month, created_by)
    values ('c2000000-0000-4000-8000-000000000001', 'c4000000-0000-4000-8000-000000000001', '2026-10-02', 'c1000000-0000-4000-8000-000000000001')$$,
  '23514', null, 'period key must be the first day of the month'
);
select throws_ok(
  $$insert into public.timesheet_snapshots (organization_id, period_id, version, employee_id, summary, content_hash, created_by)
    values ('c2000000-0000-4000-8000-000000000001', 'c6000000-0000-4000-8000-000000000001', 1,
      'c5000000-0000-4000-8000-000000000001', '{}'::jsonb, repeat('b', 64), 'c1000000-0000-4000-8000-000000000001')$$,
  '23505', null, 'one employee snapshot exists per period version'
);
select ok(
  (select rowsecurity from pg_tables where schemaname = 'public' and tablename = 'timesheet_periods'),
  'period RLS is enabled'
);
select is(
  (
    select count(*)
    from public.audit_logs
    where resource_type = 'timesheet_periods'
      and organization_id in (
        'c2000000-0000-4000-8000-000000000001',
        'c2000000-0000-4000-8000-000000000002'
      )
  ),
  2::bigint,
  'period writes are audited'
);

set local role authenticated;
set local request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000001';
select is(
  jsonb_array_length(public.preview_timesheet_closure('c4000000-0000-4000-8000-000000000001', '2026-11-01') -> 'blockers'),
  3,
  'preview lists all three blocker categories'
);
select ok(
  public.preview_timesheet_closure('c4000000-0000-4000-8000-000000000001', '2026-11-01') -> 'blockers' @> '[{"type":"MISSING_CHECKOUT","count":1}]'::jsonb,
  'missing checkout blocks closure'
);
select ok(
  public.preview_timesheet_closure('c4000000-0000-4000-8000-000000000001', '2026-11-01') -> 'blockers' @> '[{"type":"PENDING_CORRECTION","count":1}]'::jsonb,
  'pending correction blocks closure'
);
select ok(
  public.preview_timesheet_closure('c4000000-0000-4000-8000-000000000001', '2026-11-01') -> 'blockers' @> '[{"type":"PENDING_LEAVE","count":1}]'::jsonb,
  'pending leave blocks closure'
);
select throws_ok(
  $$select public.close_timesheet_period('c4000000-0000-4000-8000-000000000001', '2026-11-01')$$,
  'P0001', 'TIMESHEET_BLOCKED', 'blocked period cannot close'
);

reset role;
insert into public.attendance_sessions (
  id, organization_id, employee_id, branch_id, state, check_in_at,
  total_break_seconds, is_unscheduled
) values (
  'c7000000-0000-4000-8000-000000000003',
  'c2000000-0000-4000-8000-000000000001',
  'c5000000-0000-4000-8000-000000000001',
  'c4000000-0000-4000-8000-000000000002',
  'WORKING', '2026-10-16 09:00:00+03', 0, true
);
set local role authenticated;
set local request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000001';
select ok(
  public.preview_timesheet_closure('c4000000-0000-4000-8000-000000000002', '2026-10-01') -> 'blockers'
    @> '[{"type":"MISSING_CHECKOUT","count":1}]'::jsonb,
  'an active working session blocks closure'
);

reset role;
update public.attendance_sessions
set check_in_at = '2025-12-10 09:00:00+03'
where id = 'c7000000-0000-4000-8000-000000000003';
set local role authenticated;
set local request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000001';
select ok(
  public.preview_timesheet_closure('c4000000-0000-4000-8000-000000000002', '2025-12-01') -> 'blockers'
    @> '[{"type":"MISSING_CHECKOUT","count":1}]'::jsonb,
  'a stale unfinished session still blocks closure'
);

reset role;
update public.attendance_sessions
set state = 'ON_BREAK', current_break_started_at = '2025-12-10 12:00:00+03'
where id = 'c7000000-0000-4000-8000-000000000003';
set local role authenticated;
set local request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000001';
select ok(
  public.preview_timesheet_closure('c4000000-0000-4000-8000-000000000002', '2025-12-01') -> 'blockers'
    @> '[{"type":"MISSING_CHECKOUT","count":1}]'::jsonb,
  'an on-break session blocks closure'
);

reset role;
update public.attendance_sessions
set check_in_at = '2026-12-31 23:30:00+03',
    current_break_started_at = '2027-01-01 00:30:00+03'
where id = 'c7000000-0000-4000-8000-000000000003';
set local role authenticated;
set local request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000001';
select ok(
  public.preview_timesheet_closure('c4000000-0000-4000-8000-000000000002', '2026-12-01') -> 'blockers'
    @> '[{"type":"MISSING_CHECKOUT","count":1}]'::jsonb,
  'an overnight unfinished session blocks its check-in month'
);

reset role;
update public.attendance_sessions
set state = 'CHECKED_OUT', check_out_at = '2027-01-01 07:30:00+03',
    current_break_started_at = null, total_break_seconds = 1800,
    net_work_seconds = 27000
where id = 'c7000000-0000-4000-8000-000000000003';

set local role authenticated;
set local request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000003';
select throws_ok(
  $$select public.close_timesheet_period('c4000000-0000-4000-8000-000000000001', '2026-09-01')$$,
  '42501', null, 'unassigned manager cannot close period'
);

reset role;
set local role authenticated;
set local request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000002';
select lives_ok(
  $$select public.close_timesheet_period('c4000000-0000-4000-8000-000000000001', '2026-09-01')$$,
  'assigned manager can close a clean period with a no-show'
);
select is(
  (select status::text from public.timesheet_periods where branch_id = 'c4000000-0000-4000-8000-000000000001' and period_month = '2026-09-01'),
  'CLOSED', 'close transitions the period'
);
select is(
  (select current_version from public.timesheet_periods where branch_id = 'c4000000-0000-4000-8000-000000000001' and period_month = '2026-09-01'),
  1, 'first close creates version one'
);
select is(
  (select count(*) from public.timesheet_snapshots snapshot join public.timesheet_periods period on period.id = snapshot.period_id where period.period_month = '2026-09-01'),
  1::bigint, 'close freezes one employee summary'
);
select matches(
  (select content_hash from public.timesheet_snapshots snapshot join public.timesheet_periods period on period.id = snapshot.period_id where period.period_month = '2026-09-01'),
  '^[a-f0-9]{64}$', 'snapshot has a sha-256 hash'
);
select is(
  (select (summary ->> 'workedSeconds')::integer from public.timesheet_snapshots snapshot join public.timesheet_periods period on period.id = snapshot.period_id where period.period_month = '2026-09-01'),
  27000, 'overnight attendance belongs to its Istanbul local work date'
);
select is(
  (select (summary -> 'leaveDays' ->> 'annual')::numeric from public.timesheet_snapshots snapshot join public.timesheet_periods period on period.id = snapshot.period_id where period.period_month = '2026-09-01'),
  1::numeric, 'snapshot uses the live report leave-day calculation'
);
select lives_ok(
  $$select public.close_timesheet_period('c4000000-0000-4000-8000-000000000001', '2026-09-01')$$,
  'repeated close is idempotent'
);
select is(
  (select current_version from public.timesheet_periods where branch_id = 'c4000000-0000-4000-8000-000000000001' and period_month = '2026-09-01'),
  1, 'idempotent close does not create another version'
);
select throws_ok(
  $$select public.reopen_timesheet_period((select id from public.timesheet_periods where branch_id = 'c4000000-0000-4000-8000-000000000001' and period_month = '2026-09-01'), 'Bordro düzeltmesi gerekiyor')$$,
  '42501', null, 'manager cannot reopen a period'
);

reset role;
set local role authenticated;
set local request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000001';
select throws_ok(
  $$select public.reopen_timesheet_period((select id from public.timesheet_periods where branch_id = 'c4000000-0000-4000-8000-000000000001' and period_month = '2026-09-01'), null)$$,
  '22023', null, 'reopen requires a non-null reason'
);
select throws_ok(
  $$select public.reopen_timesheet_period((select id from public.timesheet_periods where branch_id = 'c4000000-0000-4000-8000-000000000001' and period_month = '2026-09-01'), '   ')$$,
  '22023', null, 'reopen rejects a blank reason'
);
select throws_ok(
  $$select public.reopen_timesheet_period((select id from public.timesheet_periods where branch_id = 'c4000000-0000-4000-8000-000000000001' and period_month = '2026-09-01'), 'short')$$,
  '22023', null, 'reopen rejects a short reason'
);
select throws_ok(
  $$select public.reopen_timesheet_period((select id from public.timesheet_periods where branch_id = 'c4000000-0000-4000-8000-000000000001' and period_month = '2026-09-01'), repeat('x', 501))$$,
  '22023', null, 'reopen rejects an oversized reason'
);
select lives_ok(
  $$select public.reopen_timesheet_period((select id from public.timesheet_periods where branch_id = 'c4000000-0000-4000-8000-000000000001' and period_month = '2026-09-01'), 'Bordro düzeltmesi gerekiyor')$$,
  'owner can reopen with a reason'
);
select is(
  (select status::text from public.timesheet_periods where branch_id = 'c4000000-0000-4000-8000-000000000001' and period_month = '2026-09-01'),
  'OPEN', 'reopen transitions the period while retaining history'
);
select lives_ok(
  $$select public.close_timesheet_period('c4000000-0000-4000-8000-000000000001', '2026-09-01')$$,
  'owner can close the reopened period'
);
select is(
  (select current_version from public.timesheet_periods where branch_id = 'c4000000-0000-4000-8000-000000000001' and period_month = '2026-09-01'),
  2, 're-close creates the next version'
);
select is(
  (select count(*) from public.timesheet_snapshots snapshot join public.timesheet_periods period on period.id = snapshot.period_id where period.period_month = '2026-09-01'),
  2::bigint, 'old and new snapshot versions are retained'
);

reset role;
select throws_ok(
  $$insert into public.attendance_sessions (organization_id, employee_id, branch_id, state, check_in_at, check_out_at, net_work_seconds, is_unscheduled)
    values ('c2000000-0000-4000-8000-000000000001', 'c5000000-0000-4000-8000-000000000001', 'c4000000-0000-4000-8000-000000000001', 'CHECKED_OUT', '2026-09-05 09:00:00+03', '2026-09-05 17:00:00+03', 28800, true)$$,
  'P0001', 'PERIOD_CLOSED', 'attendance cannot be inserted into a closed period'
);
select throws_ok(
  $$update public.attendance_sessions set net_work_seconds = 26000 where id = 'c7000000-0000-4000-8000-000000000001'$$,
  'P0001', 'PERIOD_CLOSED', 'attendance cannot be changed in a closed period'
);
select throws_ok(
  $$insert into public.shift_assignments (organization_id, employee_id, branch_id, planned_local_date, planned_start_at, planned_end_at, plan_snapshot, created_by)
    values ('c2000000-0000-4000-8000-000000000001', 'c5000000-0000-4000-8000-000000000001', 'c4000000-0000-4000-8000-000000000001', '2026-09-05', '2026-09-05 09:00:00+03', '2026-09-05 17:00:00+03', '{"name":"Late add"}'::jsonb, 'c1000000-0000-4000-8000-000000000001')$$,
  'P0001', 'PERIOD_CLOSED', 'shift cannot be inserted into a closed period'
);
select throws_ok(
  $$update public.shift_assignments set status = 'CANCELLED', cancelled_at = statement_timestamp(), cancelled_by = 'c1000000-0000-4000-8000-000000000001' where id = 'c7100000-0000-4000-8000-000000000001'$$,
  'P0001', 'PERIOD_CLOSED', 'shift cannot be cancelled in a closed period'
);
select throws_ok(
  $$insert into public.correction_requests (organization_id, employee_id, request_type, attendance_session_id, requested_check_out_at, reason, submitted_by)
    values ('c2000000-0000-4000-8000-000000000001', 'c5000000-0000-4000-8000-000000000001', 'TIME_CORRECTION', 'c7000000-0000-4000-8000-000000000001', '2026-10-01 08:00:00+03', 'Saat düzeltmesi', 'c1000000-0000-4000-8000-000000000004')$$,
  'P0001', 'PERIOD_CLOSED', 'correction cannot target a closed period'
);
select throws_ok(
  $$update public.leave_requests set status = 'CANCELLED', cancelled_by = 'c1000000-0000-4000-8000-000000000001', cancelled_at = statement_timestamp(), cancellation_reason = 'Plan değişti' where start_date = '2026-09-20'$$,
  'P0001', 'PERIOD_CLOSED', 'approved leave cannot be cancelled in a closed period'
);
select lives_ok(
  $$update public.employee_branch_assignments
    set end_date = '2026-11-10', ended_by = 'c1000000-0000-4000-8000-000000000001'
    where employee_id = 'c5000000-0000-4000-8000-000000000001'$$,
  'future assignment ending remains allowed after a historical month closes'
);
select throws_ok(
  $$update public.employee_branch_assignments set end_date = '2026-09-10', ended_by = 'c1000000-0000-4000-8000-000000000001' where employee_id = 'c5000000-0000-4000-8000-000000000001'$$,
  'P0001', 'PERIOD_CLOSED', 'branch assignment history cannot be changed across a closed period'
);
set local role authenticated;
set local request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000001';
select lives_ok(
  $$select public.reopen_timesheet_period((select id from public.timesheet_periods where branch_id = 'c4000000-0000-4000-8000-000000000001' and period_month = '2026-09-01'), 'Yeni düzeltme gerekli')$$,
  'owner can reopen before a correction'
);
reset role;
select lives_ok(
  $$update public.attendance_sessions set net_work_seconds = 26000 where id = 'c7000000-0000-4000-8000-000000000001'$$,
  'attendance changes are allowed after reopen'
);
set local role authenticated;
set local request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000001';
select lives_ok(
  $$select public.close_timesheet_period('c4000000-0000-4000-8000-000000000001', '2026-09-01')$$,
  'period can be closed again after the correction'
);

select * from finish();
rollback;
