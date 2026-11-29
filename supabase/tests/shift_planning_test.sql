begin;

create extension if not exists pgtap with schema extensions;
select plan(25);

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at)
values
  ('f0000000-0000-4000-8000-000000000001', 'owner-f@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('f0000000-0000-4000-8000-000000000002', 'manager-f@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('f0000000-0000-4000-8000-000000000003', 'employee-f1@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('f0000000-0000-4000-8000-000000000004', 'employee-f2@test.invalid', '{}'::jsonb, statement_timestamp());

insert into public.organizations (id, name, created_by)
values ('ff000000-0000-4000-8000-000000000001', 'Organization F', 'f0000000-0000-4000-8000-000000000001');

insert into public.organization_memberships (id, organization_id, user_id, role, status, activated_at)
values
  ('f1000000-0000-4000-8000-000000000001', 'ff000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000001', 'OWNER', 'ACTIVE', statement_timestamp()),
  ('f1000000-0000-4000-8000-000000000002', 'ff000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000002', 'MANAGER', 'ACTIVE', statement_timestamp()),
  ('f1000000-0000-4000-8000-000000000003', 'ff000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000003', 'EMPLOYEE', 'ACTIVE', statement_timestamp()),
  ('f1000000-0000-4000-8000-000000000004', 'ff000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000004', 'EMPLOYEE', 'ACTIVE', statement_timestamp());

insert into public.branches (id, organization_id, name, created_by)
values
  ('f2000000-0000-4000-8000-000000000001', 'ff000000-0000-4000-8000-000000000001', 'F Merkez', 'f0000000-0000-4000-8000-000000000001'),
  ('f2000000-0000-4000-8000-000000000002', 'ff000000-0000-4000-8000-000000000001', 'F Destek', 'f0000000-0000-4000-8000-000000000001');

insert into public.manager_branch_assignments (organization_id, manager_membership_id, branch_id, start_date, created_by)
values ('ff000000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-000000000002', 'f2000000-0000-4000-8000-000000000001', '2026-01-01', 'f0000000-0000-4000-8000-000000000001');

insert into public.employees (id, organization_id, membership_id, full_name, employee_number, employment_start_date, status, deactivated_at, created_by)
values
  ('f3000000-0000-4000-8000-000000000001', 'ff000000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-000000000003', 'Employee F1', 'F-001', '2026-01-01', 'ACTIVE', null, 'f0000000-0000-4000-8000-000000000001'),
  ('f3000000-0000-4000-8000-000000000002', 'ff000000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-000000000004', 'Employee F2', 'F-002', '2026-01-01', 'ACTIVE', null, 'f0000000-0000-4000-8000-000000000001');

insert into public.employee_branch_assignments (organization_id, employee_id, branch_id, assignment_type, start_date, created_by)
values
  ('ff000000-0000-4000-8000-000000000001', 'f3000000-0000-4000-8000-000000000001', 'f2000000-0000-4000-8000-000000000001', 'PRIMARY', '2026-01-01', 'f0000000-0000-4000-8000-000000000001'),
  ('ff000000-0000-4000-8000-000000000001', 'f3000000-0000-4000-8000-000000000002', 'f2000000-0000-4000-8000-000000000002', 'PRIMARY', '2026-01-01', 'f0000000-0000-4000-8000-000000000001');

select has_table('public', 'shift_templates', 'shift templates table exists');
select has_table('public', 'shift_assignments', 'shift assignments table exists');

set local role authenticated;
set local request.jwt.claim.sub = 'f0000000-0000-4000-8000-000000000001';

select lives_ok(
  $$select public.create_shift_template(null, 'Standart', '09:00', '18:00', 60, 10, 10)$$,
  'owner can create an organization-wide template'
);

set local request.jwt.claim.sub = 'f0000000-0000-4000-8000-000000000002';

select lives_ok(
  $$select public.create_shift_template('f2000000-0000-4000-8000-000000000001', 'Gece', '22:00', '06:00', 30, 5, 5)$$,
  'manager can create a template for an assigned branch'
);

select throws_ok(
  $$select public.create_shift_template(null, 'Yasak', '09:00', '18:00', 0, 0, 0)$$,
  '42501', null,
  'manager cannot create an organization-wide template'
);

select throws_ok(
  $$select public.create_shift_template('f2000000-0000-4000-8000-000000000002', 'Yasak', '09:00', '18:00', 0, 0, 0)$$,
  '42501', null,
  'manager cannot create a template for another branch'
);

select lives_ok(
  $$select public.create_shift_assignment(
    'f3000000-0000-4000-8000-000000000001',
    'f2000000-0000-4000-8000-000000000001',
    '2026-09-22',
    (select id from public.shift_templates where name = 'Gece'),
    null, null, 0, 0, 0, false
  )$$,
  'manager can schedule a template shift in scope'
);

select is(
  (
    select planned_end_at - planned_start_at
    from public.shift_assignments
    where employee_id = 'f3000000-0000-4000-8000-000000000001'
  ),
  interval '8 hours',
  'overnight shift produces the correct instant range'
);

select is(
  (
    select plan_snapshot ->> 'isOvernight'
    from public.shift_assignments
    where employee_id = 'f3000000-0000-4000-8000-000000000001'
  ),
  'true',
  'shift stores an overnight plan snapshot'
);

select throws_ok(
  $$select public.create_shift_assignment(
    'f3000000-0000-4000-8000-000000000001',
    'f2000000-0000-4000-8000-000000000001',
    '2026-09-23', null, '01:00', '03:00', 0, 0, 0, false
  )$$,
  '23P01', null,
  'overlapping overnight employee shifts are rejected'
);

select lives_ok(
  $$select public.create_shift_assignment(
    'f3000000-0000-4000-8000-000000000001',
    'f2000000-0000-4000-8000-000000000001',
    '2026-09-23', null, '07:00', '09:00', 0, 0, 0, false
  )$$,
  'non-overlapping shifts on the same local date are allowed'
);

select throws_ok(
  $$select public.create_shift_assignment(
    'f3000000-0000-4000-8000-000000000002',
    'f2000000-0000-4000-8000-000000000001',
    '2026-09-24', null, '09:00', '17:00', 0, 0, 0, false
  )$$,
  '23514', null,
  'missing branch assignment requires explicit support confirmation'
);

select throws_ok(
  $$select public.create_shift_assignment(
    'f3000000-0000-4000-8000-000000000002',
    'f2000000-0000-4000-8000-000000000001',
    '2026-09-24', null, '09:00', '17:00', 0, 0, 0, true
  )$$,
  '42501', null,
  'target-only manager cannot create a cross-branch support assignment'
);

set local request.jwt.claim.sub = 'f0000000-0000-4000-8000-000000000001';

select lives_ok(
  $$select public.create_shift_assignment(
    'f3000000-0000-4000-8000-000000000002',
    'f2000000-0000-4000-8000-000000000001',
    '2026-09-24', null, '09:00', '17:00', 30, 5, 5, true
  )$$,
  'owner can create support assignment and shift in one command'
);

select is(
  (
    select count(*) from public.employee_branch_assignments
    where employee_id = 'f3000000-0000-4000-8000-000000000002'
      and branch_id = 'f2000000-0000-4000-8000-000000000001'
      and assignment_type = 'SUPPORT'
      and start_date = '2026-09-24'
      and end_date = '2026-09-24'
  ),
  1::bigint,
  'single flow creates a one-day support assignment'
);

select lives_ok(
  $$select public.cancel_shift_assignment(
    (select id from public.shift_assignments
     where employee_id = 'f3000000-0000-4000-8000-000000000002')
  )$$,
  'owner can cancel a scheduled shift'
);

select lives_ok(
  $$select public.create_shift_assignment(
    'f3000000-0000-4000-8000-000000000002',
    'f2000000-0000-4000-8000-000000000001',
    '2026-09-24', null, '09:00', '17:00', 30, 5, 5, false
  )$$,
  'cancelled shift no longer blocks a replacement time range'
);

select lives_ok(
  $$select public.create_shift_assignment(
    'f3000000-0000-4000-8000-000000000002',
    'f2000000-0000-4000-8000-000000000001',
    '2026-09-25', null, '22:00', '06:00', 30, 5, 5, true
  )$$,
  'owner can create an overnight cross-branch shift with support'
);

select is(
  (
    select count(*) from public.employee_branch_assignments
    where employee_id = 'f3000000-0000-4000-8000-000000000002'
      and branch_id = 'f2000000-0000-4000-8000-000000000001'
      and assignment_type = 'SUPPORT'
      and start_date = '2026-09-25'
      and end_date = '2026-09-26'
  ),
  1::bigint,
  'overnight support assignment spans both local dates'
);

reset role;

insert into public.attendance_sessions (
  id, organization_id, employee_id, branch_id, shift_assignment_id, state,
  check_in_at, planned_start_at, planned_end_at, plan_snapshot, is_unscheduled
)
select
  'f4000000-0000-4000-8000-000000000001', organization_id, employee_id,
  branch_id, id, 'WORKING', planned_start_at, planned_start_at,
  planned_end_at, plan_snapshot, false
from public.shift_assignments
where employee_id = 'f3000000-0000-4000-8000-000000000002'
  and planned_local_date = '2026-09-25';

set local role authenticated;
set local request.jwt.claim.sub = 'f0000000-0000-4000-8000-000000000001';

select throws_ok(
  $$select public.cancel_shift_assignment(
    (select id from public.shift_assignments
     where employee_id = 'f3000000-0000-4000-8000-000000000002'
       and planned_local_date = '2026-09-25')
  )$$,
  '23514', 'shift with attendance cannot be cancelled',
  'shift cancellation RPC rejects a shift with attendance'
);

reset role;

select throws_ok(
  $$update public.shift_assignments
    set status = 'CANCELLED',
        cancelled_at = statement_timestamp(),
        cancelled_by = 'f0000000-0000-4000-8000-000000000001'
    where employee_id = 'f3000000-0000-4000-8000-000000000002'
      and planned_local_date = '2026-09-25'
      and status = 'SCHEDULED'$$,
  '23514', 'shift with attendance cannot be cancelled',
  'shift update trigger rejects direct cancellation with attendance'
);

update public.employees
set status = 'INACTIVE', deactivated_at = statement_timestamp()
where id = 'f3000000-0000-4000-8000-000000000001';

set local role authenticated;
set local request.jwt.claim.sub = 'f0000000-0000-4000-8000-000000000001';

select throws_ok(
  $$select public.create_shift_assignment(
    'f3000000-0000-4000-8000-000000000001',
    'f2000000-0000-4000-8000-000000000001',
    '2026-09-25', null, '09:00', '17:00', 0, 0, 0, false
  )$$,
  '23514', null,
  'inactive employee cannot receive a future shift'
);

reset role;

select throws_ok(
  $$update public.shift_assignments
    set planned_start_at = planned_start_at + interval '1 hour'
    where employee_id = 'f3000000-0000-4000-8000-000000000001'$$,
  '23514', null,
  'shift plan snapshots and instants are immutable'
);

select throws_ok(
  $$delete from public.shift_assignments$$,
  'P0001', null,
  'shift assignments cannot be deleted'
);

set local role authenticated;
set local request.jwt.claim.sub = 'f0000000-0000-4000-8000-000000000003';

select is(
  (select count(*) from public.shift_assignments where employee_id <> 'f3000000-0000-4000-8000-000000000001'),
  0::bigint,
  'employee cannot read another employee shifts'
);

select * from finish();
rollback;
