begin;

create extension if not exists pgtap with schema extensions;
select plan(29);

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('81000000-0000-4000-8000-000000000001', 'owner-correction@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('81000000-0000-4000-8000-000000000002', 'manager-correction@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('81000000-0000-4000-8000-000000000003', 'employee-correction@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('81000000-0000-4000-8000-000000000004', 'other-manager@test.invalid', '{}'::jsonb, statement_timestamp());

insert into public.organizations (id, name, created_by)
values ('82000000-0000-4000-8000-000000000001', 'Correction Org', '81000000-0000-4000-8000-000000000001');

insert into public.organization_memberships (id, organization_id, user_id, role, status, activated_at) values
  ('83000000-0000-4000-8000-000000000001', '82000000-0000-4000-8000-000000000001', '81000000-0000-4000-8000-000000000001', 'OWNER', 'ACTIVE', statement_timestamp()),
  ('83000000-0000-4000-8000-000000000002', '82000000-0000-4000-8000-000000000001', '81000000-0000-4000-8000-000000000002', 'MANAGER', 'ACTIVE', statement_timestamp()),
  ('83000000-0000-4000-8000-000000000003', '82000000-0000-4000-8000-000000000001', '81000000-0000-4000-8000-000000000003', 'EMPLOYEE', 'ACTIVE', statement_timestamp()),
  ('83000000-0000-4000-8000-000000000004', '82000000-0000-4000-8000-000000000001', '81000000-0000-4000-8000-000000000004', 'MANAGER', 'ACTIVE', statement_timestamp());

insert into public.branches (id, organization_id, name, created_by) values
  ('84000000-0000-4000-8000-000000000001', '82000000-0000-4000-8000-000000000001', 'Correction Branch', '81000000-0000-4000-8000-000000000001'),
  ('84000000-0000-4000-8000-000000000002', '82000000-0000-4000-8000-000000000001', 'Other Branch', '81000000-0000-4000-8000-000000000001');

insert into public.manager_branch_assignments (organization_id, manager_membership_id, branch_id, start_date, created_by) values
  ('82000000-0000-4000-8000-000000000001', '83000000-0000-4000-8000-000000000002', '84000000-0000-4000-8000-000000000001', '2026-01-01', '81000000-0000-4000-8000-000000000001'),
  ('82000000-0000-4000-8000-000000000001', '83000000-0000-4000-8000-000000000004', '84000000-0000-4000-8000-000000000002', '2026-01-01', '81000000-0000-4000-8000-000000000001');

insert into public.employees (id, organization_id, membership_id, full_name, employee_number, employment_start_date, created_by) values
  ('85000000-0000-4000-8000-000000000001', '82000000-0000-4000-8000-000000000001', '83000000-0000-4000-8000-000000000003', 'Correction Employee', 'C-001', '2026-01-01', '81000000-0000-4000-8000-000000000001'),
  ('85000000-0000-4000-8000-000000000002', '82000000-0000-4000-8000-000000000001', '83000000-0000-4000-8000-000000000002', 'Working Manager', 'C-002', '2026-01-01', '81000000-0000-4000-8000-000000000001'),
  ('85000000-0000-4000-8000-000000000003', '82000000-0000-4000-8000-000000000001', '83000000-0000-4000-8000-000000000001', 'Working Owner', 'C-003', '2026-01-01', '81000000-0000-4000-8000-000000000001');

insert into public.employee_branch_assignments (organization_id, employee_id, branch_id, assignment_type, start_date, created_by) values
  ('82000000-0000-4000-8000-000000000001', '85000000-0000-4000-8000-000000000001', '84000000-0000-4000-8000-000000000001', 'PRIMARY', '2026-01-01', '81000000-0000-4000-8000-000000000001'),
  ('82000000-0000-4000-8000-000000000001', '85000000-0000-4000-8000-000000000002', '84000000-0000-4000-8000-000000000001', 'PRIMARY', '2026-01-01', '81000000-0000-4000-8000-000000000001'),
  ('82000000-0000-4000-8000-000000000001', '85000000-0000-4000-8000-000000000003', '84000000-0000-4000-8000-000000000001', 'PRIMARY', '2026-01-01', '81000000-0000-4000-8000-000000000001');

insert into public.attendance_sessions (
  id, organization_id, employee_id, branch_id, state, check_in_at,
  check_out_at, net_work_seconds, is_unscheduled
) values
  ('86000000-0000-4000-8000-000000000001', '82000000-0000-4000-8000-000000000001', '85000000-0000-4000-8000-000000000001', '84000000-0000-4000-8000-000000000001', 'CHECKED_OUT', statement_timestamp() - interval '9 hours', statement_timestamp() - interval '1 hour', 28800, true),
  ('86000000-0000-4000-8000-000000000002', '82000000-0000-4000-8000-000000000001', '85000000-0000-4000-8000-000000000002', '84000000-0000-4000-8000-000000000001', 'MISSING_CHECKOUT', statement_timestamp() - interval '20 hours', null, null, true),
  ('86000000-0000-4000-8000-000000000003', '82000000-0000-4000-8000-000000000001', '85000000-0000-4000-8000-000000000003', '84000000-0000-4000-8000-000000000001', 'MISSING_CHECKOUT', statement_timestamp() - interval '20 hours', null, null, true);

insert into public.shift_assignments (
  id, organization_id, employee_id, branch_id, planned_local_date,
  planned_start_at, planned_end_at, plan_snapshot, created_by
) values (
  '87000000-0000-4000-8000-000000000001', '82000000-0000-4000-8000-000000000001',
  '85000000-0000-4000-8000-000000000001', '84000000-0000-4000-8000-000000000001',
  current_date - 1, statement_timestamp() - interval '30 hours', statement_timestamp() - interval '22 hours',
  '{"name":"Absence Shift","expectedBreakMinutes":60,"lateToleranceMinutes":5,"earlyDepartureToleranceMinutes":5}'::jsonb,
  '81000000-0000-4000-8000-000000000001'
);

select has_table('public', 'correction_requests', 'correction request table exists');
select has_table('public', 'attendance_adjustments', 'immutable adjustment table exists');
select has_table('public', 'notifications', 'notification table exists');

set local role authenticated;
set local request.jwt.claim.sub = '81000000-0000-4000-8000-000000000003';

select lives_ok(
  $$select public.submit_correction_request(
    'TIME_CORRECTION', '86000000-0000-4000-8000-000000000001', null,
    statement_timestamp() - interval '8 hours 30 minutes', null, 'Giriş saatim düzeltilmeli'
  )$$,
  'employee can submit a time correction'
);
select is((select status::text from public.correction_requests), 'PENDING', 'new request is pending');
reset role;
select is((select count(*) from public.notifications where notification_type = 'CORRECTION_SUBMITTED'), 2::bigint, 'owner and scoped manager are notified');
set local role authenticated;
set local request.jwt.claim.sub = '81000000-0000-4000-8000-000000000003';
select throws_ok(
  $$select public.submit_correction_request(
    'TIME_CORRECTION', '86000000-0000-4000-8000-000000000001', null,
    statement_timestamp(), null, 'Duplicate pending correction'
  )$$,
  '23505', null, 'duplicate pending target is rejected'
);

reset role;
select set_config('app.test_correction_request_id', (select id::text from public.correction_requests limit 1), true);
set local role authenticated;
set local request.jwt.claim.sub = '81000000-0000-4000-8000-000000000004';
select is((select count(*) from public.correction_requests), 0::bigint, 'out-of-scope manager cannot read request');
select throws_ok(
  $$select public.review_correction_request(
    current_setting('app.test_correction_request_id')::uuid,
    'APPROVED', 'Onay', null
  )$$,
  '42501', null, 'out-of-scope manager cannot review request'
);

reset role;
set local role authenticated;
set local request.jwt.claim.sub = '81000000-0000-4000-8000-000000000002';
select is((select count(*) from public.correction_requests), 1::bigint, 'scoped manager can read request');
select lives_ok(
  $$select public.review_correction_request(
    (select id from public.correction_requests where attendance_session_id = '86000000-0000-4000-8000-000000000001'),
    'APPROVED', 'Saat doğrulandı', null
  )$$,
  'scoped manager can approve employee correction'
);
select is((select status::text from public.correction_requests), 'APPROVED', 'review records approved status');
select ok((select has_correction from public.attendance_sessions where id = '86000000-0000-4000-8000-000000000001'), 'session projection is marked corrected');
select is((select adjustment_version from public.attendance_sessions where id = '86000000-0000-4000-8000-000000000001'), 1, 'session projection version increments');
select is((select count(*) from public.attendance_adjustments), 1::bigint, 'approval creates immutable adjustment');
select ok((select before_state <> after_state from public.attendance_adjustments), 'adjustment retains distinct before and after values');
reset role;
select throws_ok($$update public.attendance_adjustments set reason = 'changed'$$, 'P0001', null, 'adjustment cannot be changed');
set local role authenticated;
set local request.jwt.claim.sub = '81000000-0000-4000-8000-000000000002';
select throws_ok(
  $$select public.review_correction_request(
    (select id from public.correction_requests limit 1), 'REJECTED', 'Again', null
  )$$,
  '23514', null, 'reviewed request cannot be reviewed twice'
);
reset role;
select is((select count(*) from public.notifications where notification_type = 'CORRECTION_APPROVED'), 1::bigint, 'employee receives approval notification');
set local role authenticated;
set local request.jwt.claim.sub = '81000000-0000-4000-8000-000000000002';

select lives_ok(
  $$select public.submit_correction_request(
    'MISSING_CHECKOUT', '86000000-0000-4000-8000-000000000002', null,
    null, statement_timestamp() - interval '12 hours', 'Çıkış kaydım eksik'
  )$$,
  'manager can submit a correction for own attendance'
);
select throws_ok(
  $$select public.review_correction_request(
    (select id from public.correction_requests where attendance_session_id = '86000000-0000-4000-8000-000000000002'),
    'APPROVED', 'Self review', null
  )$$,
  '42501', null, 'manager cannot review own request'
);

reset role;
set local role authenticated;
set local request.jwt.claim.sub = '81000000-0000-4000-8000-000000000001';
select lives_ok(
  $$select public.submit_correction_request(
    'MISSING_CHECKOUT', '86000000-0000-4000-8000-000000000003', null,
    null, statement_timestamp() - interval '12 hours', 'Owner checkout correction'
  )$$,
  'owner can submit own correction'
);
select throws_ok(
  $$select public.review_correction_request(
    (select id from public.correction_requests where attendance_session_id = '86000000-0000-4000-8000-000000000003'),
    'APPROVED', 'Onay', null
  )$$,
  '22023', null, 'owner self-correction requires explicit reason'
);
select lives_ok(
  $$select public.review_correction_request(
    (select id from public.correction_requests where attendance_session_id = '86000000-0000-4000-8000-000000000003'),
    'APPROVED', 'Onay', 'İşletme sahibinin tek yetkili olduğu test ortamı'
  )$$,
  'owner self-correction with explicit reason is auditable'
);
select is((select count(*) from public.audit_logs where action = 'SELF_CORRECTION_REVIEWED'), 1::bigint, 'owner self-correction has explicit audit record');

reset role;
set local role authenticated;
set local request.jwt.claim.sub = '81000000-0000-4000-8000-000000000003';
select lives_ok(
  $$select public.submit_correction_request(
    'ABSENCE_EXCUSE', null, '87000000-0000-4000-8000-000000000001',
    null, null, 'Doktor raporu ile belgelenen hastalık'
  )$$,
  'employee can submit shift-targeted absence excuse'
);

reset role;
set local role authenticated;
set local request.jwt.claim.sub = '81000000-0000-4000-8000-000000000002';
select lives_ok(
  $$select public.review_correction_request(
    (select id from public.correction_requests where shift_assignment_id = '87000000-0000-4000-8000-000000000001'),
    'APPROVED', 'Rapor bilgisi doğrulandı', null
  )$$,
  'manager can approve absence without creating fake attendance'
);
select ok((select absence_excused_at is not null from public.shift_assignments where id = '87000000-0000-4000-8000-000000000001'), 'shift records excused absence outcome');
select is((select count(*) from public.attendance_sessions where shift_assignment_id = '87000000-0000-4000-8000-000000000001'), 0::bigint, 'absence does not create attendance session');

select * from finish();
rollback;
