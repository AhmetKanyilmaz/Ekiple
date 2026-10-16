begin;

create extension if not exists pgtap with schema extensions;
select plan(17);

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
  (select count(*) from public.audit_logs where resource_type = 'timesheet_periods'),
  2::bigint,
  'period writes are audited'
);

select * from finish();
rollback;
