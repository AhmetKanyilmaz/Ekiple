create extension if not exists pgtap with schema extensions;
create extension if not exists dblink with schema extensions;

select plan(5);

drop function if exists public.test_hold_timesheet_mutation();
set session_replication_role = replica;
delete from public.timesheet_snapshots
where organization_id = 'd2000000-0000-4000-8000-000000000001';
delete from public.timesheet_periods
where organization_id = 'd2000000-0000-4000-8000-000000000001';
delete from public.shift_assignments
where organization_id = 'd2000000-0000-4000-8000-000000000001';
delete from public.employees
where organization_id = 'd2000000-0000-4000-8000-000000000001';
delete from public.branches
where organization_id = 'd2000000-0000-4000-8000-000000000001';
delete from public.organization_memberships
where organization_id = 'd2000000-0000-4000-8000-000000000001';
delete from public.audit_logs
where organization_id = 'd2000000-0000-4000-8000-000000000001';
delete from public.organizations
where id = 'd2000000-0000-4000-8000-000000000001';
delete from auth.users
where id = 'd1000000-0000-4000-8000-000000000001';
set session_replication_role = origin;

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at)
values (
  'd1000000-0000-4000-8000-000000000001',
  'timesheet-race@test.invalid',
  '{}'::jsonb,
  statement_timestamp()
);

insert into public.organizations (id, name, created_by)
values (
  'd2000000-0000-4000-8000-000000000001',
  'Timesheet Race Org',
  'd1000000-0000-4000-8000-000000000001'
);

insert into public.organization_memberships (
  id, organization_id, user_id, role, status, activated_at
) values (
  'd3000000-0000-4000-8000-000000000001',
  'd2000000-0000-4000-8000-000000000001',
  'd1000000-0000-4000-8000-000000000001',
  'OWNER', 'ACTIVE', statement_timestamp()
);

insert into public.branches (id, organization_id, name, created_by)
values (
  'd4000000-0000-4000-8000-000000000001',
  'd2000000-0000-4000-8000-000000000001',
  'Timesheet Race Branch',
  'd1000000-0000-4000-8000-000000000001'
);

insert into public.employees (
  id, organization_id, full_name, employee_number,
  employment_start_date, created_by
) values (
  'd5000000-0000-4000-8000-000000000001',
  'd2000000-0000-4000-8000-000000000001',
  'Race Employee', 'RACE-001', '2035-01-01',
  'd1000000-0000-4000-8000-000000000001'
);

insert into public.shift_assignments (
  id, organization_id, employee_id, branch_id, planned_local_date,
  planned_start_at, planned_end_at, plan_snapshot, created_by
) values (
  'd6000000-0000-4000-8000-000000000001',
  'd2000000-0000-4000-8000-000000000001',
  'd5000000-0000-4000-8000-000000000001',
  'd4000000-0000-4000-8000-000000000001',
  '2035-08-10', '2035-08-10 09:00:00+03', '2035-08-10 17:00:00+03',
  '{"name":"Race Shift"}'::jsonb,
  'd1000000-0000-4000-8000-000000000001'
);

create function public.test_hold_timesheet_mutation()
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.shift_assignments
  set status = 'CANCELLED',
      cancelled_at = statement_timestamp(),
      cancelled_by = 'd1000000-0000-4000-8000-000000000001'
  where id = 'd6000000-0000-4000-8000-000000000001';
  perform pg_catalog.pg_sleep(1.5);
end;
$$;

select extensions.dblink_connect(
  'timesheet_race',
  format('host=%s port=%s dbname=%L user=postgres password=postgres', inet_server_addr(), inet_server_port(), current_database())
);
select is(
  extensions.dblink_send_query(
    'timesheet_race',
    'select public.test_hold_timesheet_mutation()'
  ),
  1,
  'concurrent shift mutation starts'
);
select pg_catalog.pg_sleep(0.25);
select is(
  extensions.dblink_is_busy('timesheet_race'),
  1,
  'concurrent mutation is still open before closure starts'
);

set role authenticated;
select set_config(
  'request.jwt.claim.sub',
  'd1000000-0000-4000-8000-000000000001',
  false
);
select lives_ok(
  $$select public.close_timesheet_period(
    'd4000000-0000-4000-8000-000000000001',
    '2035-08-01'
  )$$,
  'closure waits for an in-flight mutation and then succeeds'
);
reset role;

select is(
  extensions.dblink_is_busy('timesheet_race'),
  0,
  'closure returns only after the concurrent mutation commits'
);
select is(
  (
    select count(*)
    from public.timesheet_snapshots snapshot
    join public.timesheet_periods period on period.id = snapshot.period_id
    where period.branch_id = 'd4000000-0000-4000-8000-000000000001'
      and period.period_month = '2035-08-01'
  ),
  0::bigint,
  'snapshot excludes the shift cancelled before serialized closure'
);

select *
from extensions.dblink_get_result('timesheet_race') as result(value text);
select extensions.dblink_disconnect('timesheet_race');

set session_replication_role = replica;
delete from public.timesheet_snapshots
where organization_id = 'd2000000-0000-4000-8000-000000000001';
delete from public.timesheet_periods
where organization_id = 'd2000000-0000-4000-8000-000000000001';
delete from public.shift_assignments
where organization_id = 'd2000000-0000-4000-8000-000000000001';
delete from public.employees
where organization_id = 'd2000000-0000-4000-8000-000000000001';
delete from public.branches
where organization_id = 'd2000000-0000-4000-8000-000000000001';
delete from public.organization_memberships
where organization_id = 'd2000000-0000-4000-8000-000000000001';
delete from public.audit_logs
where organization_id = 'd2000000-0000-4000-8000-000000000001';
delete from public.organizations
where id = 'd2000000-0000-4000-8000-000000000001';
delete from auth.users
where id = 'd1000000-0000-4000-8000-000000000001';
set session_replication_role = origin;

drop function public.test_hold_timesheet_mutation();

select * from finish();
