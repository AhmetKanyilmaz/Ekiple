begin;

create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('a1000000-0000-4000-8000-000000000001', 'owner-notify@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('a1000000-0000-4000-8000-000000000002', 'manager-notify@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('a1000000-0000-4000-8000-000000000003', 'employee-notify@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('a1000000-0000-4000-8000-000000000004', 'other-manager-notify@test.invalid', '{}'::jsonb, statement_timestamp());

insert into public.organizations (id, name, created_by) values
  ('a2000000-0000-4000-8000-000000000001', 'Notification Org', 'a1000000-0000-4000-8000-000000000001');

insert into public.organization_memberships (id, organization_id, user_id, role, status, activated_at) values
  ('a3000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'OWNER', 'ACTIVE', statement_timestamp()),
  ('a3000000-0000-4000-8000-000000000002', 'a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 'MANAGER', 'ACTIVE', statement_timestamp()),
  ('a3000000-0000-4000-8000-000000000003', 'a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000003', 'EMPLOYEE', 'ACTIVE', statement_timestamp()),
  ('a3000000-0000-4000-8000-000000000004', 'a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000004', 'MANAGER', 'ACTIVE', statement_timestamp());

insert into public.branches (id, organization_id, name, created_by) values
  ('a4000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'Scoped Branch', 'a1000000-0000-4000-8000-000000000001'),
  ('a4000000-0000-4000-8000-000000000002', 'a2000000-0000-4000-8000-000000000001', 'Other Branch', 'a1000000-0000-4000-8000-000000000001');

insert into public.manager_branch_assignments (organization_id, manager_membership_id, branch_id, start_date, created_by) values
  ('a2000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000002', 'a4000000-0000-4000-8000-000000000001', current_date - 1, 'a1000000-0000-4000-8000-000000000001'),
  ('a2000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000004', 'a4000000-0000-4000-8000-000000000002', current_date - 1, 'a1000000-0000-4000-8000-000000000001');

insert into public.employees (id, organization_id, membership_id, full_name, employee_number, employment_start_date, created_by) values
  ('a5000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000003', 'Notification Employee', 'N-001', current_date - 10, 'a1000000-0000-4000-8000-000000000001');

insert into public.employee_branch_assignments (organization_id, employee_id, branch_id, assignment_type, start_date, created_by) values
  ('a2000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000001', 'PRIMARY', current_date - 10, 'a1000000-0000-4000-8000-000000000001');

insert into public.shift_assignments (
  id, organization_id, employee_id, branch_id, planned_local_date,
  planned_start_at, planned_end_at, plan_snapshot, created_by
) values (
  'a6000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001',
  'a5000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000001',
  current_date, statement_timestamp(), statement_timestamp() + interval '8 hours',
  '{"name":"Day","expectedBreakMinutes":30,"lateToleranceMinutes":5,"earlyDepartureToleranceMinutes":5}'::jsonb,
  'a1000000-0000-4000-8000-000000000001'
);

select has_table('public', 'push_devices', 'push device table exists');
select has_table('public', 'notification_push_deliveries', 'push delivery table exists');
select has_table('public', 'shift_attendance_alerts', 'shift alert table exists');
select enum_has_labels(
  'public', 'shift_attendance_alert_status',
  array['NO_SHOW_PENDING', 'ARRIVED_LATE', 'RESOLVED'],
  'shift alert status is explicit'
);

set local role authenticated;
set local request.jwt.claim.sub = 'a1000000-0000-4000-8000-000000000003';
select lives_ok(
  $$insert into public.push_devices (organization_id, user_id, platform, expo_push_token, device_label)
    values ('a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000003', 'IOS', 'ExponentPushToken[employee-device]', 'Ahmet iPhone')$$,
  'user can register own push device'
);
select throws_ok(
  $$insert into public.push_devices (organization_id, user_id, platform, expo_push_token)
    values ('a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 'ANDROID', 'ExponentPushToken[other-device]')$$,
  '42501', null, 'user cannot register another user device'
);
select is((select count(*) from public.push_devices), 1::bigint, 'user sees own device');
select throws_ok(
  $$select expo_push_token from public.push_devices$$,
  '42501', null, 'push token cannot be selected by authenticated users'
);

reset role;
insert into public.shift_attendance_alerts (
  organization_id, shift_assignment_id, employee_id, branch_id, status, detected_at
) values (
  'a2000000-0000-4000-8000-000000000001', 'a6000000-0000-4000-8000-000000000001',
  'a5000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000001',
  'NO_SHOW_PENDING', statement_timestamp()
);

set local role authenticated;
set local request.jwt.claim.sub = 'a1000000-0000-4000-8000-000000000002';
select is((select count(*) from public.shift_attendance_alerts), 1::bigint, 'scoped manager sees branch alert');
reset role;
set local role authenticated;
set local request.jwt.claim.sub = 'a1000000-0000-4000-8000-000000000004';
select is((select count(*) from public.shift_attendance_alerts), 0::bigint, 'other manager cannot see branch alert');

reset role;
select throws_ok(
  $$insert into public.shift_attendance_alerts (
      organization_id, shift_assignment_id, employee_id, branch_id, status, detected_at
    ) values (
      'a2000000-0000-4000-8000-000000000001', 'a6000000-0000-4000-8000-000000000001',
      'a5000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000001',
      'NO_SHOW_PENDING', statement_timestamp()
    )$$,
  '23505', null, 'one alert is allowed per shift'
);

insert into public.notifications (
  id, organization_id, recipient_user_id, notification_type, title, body, deduplication_key
) values (
  'a7000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001',
  'a1000000-0000-4000-8000-000000000003', 'SHIFT_REMINDER', 'Vardiya hatırlatması',
  'Vardiyanız 60 dakika sonra başlayacak.', 'shift-reminder:a6000000-0000-4000-8000-000000000001'
);

insert into public.notification_push_deliveries (
  organization_id, notification_id, push_device_id, status
) select
  'a2000000-0000-4000-8000-000000000001', 'a7000000-0000-4000-8000-000000000001', id, 'PENDING'
from public.push_devices;

select is((select count(*) from public.notification_push_deliveries), 1::bigint, 'one delivery is queued');
select throws_ok(
  $$insert into public.notification_push_deliveries (
      organization_id, notification_id, push_device_id, status
    ) select
      'a2000000-0000-4000-8000-000000000001', 'a7000000-0000-4000-8000-000000000001', id, 'PENDING'
    from public.push_devices$$,
  '23505', null, 'notification device pair is unique'
);

select is(
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'push_devices'),
  4::bigint,
  'push devices have select, insert, update, and delete policies'
);
select is(
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'shift_attendance_alerts'),
  1::bigint,
  'shift alerts have one scoped select policy'
);
select ok(
  (select rowsecurity from pg_tables where schemaname = 'public' and tablename = 'notification_push_deliveries'),
  'push deliveries have RLS enabled'
);
select is(
  (select count(*) from public.audit_logs where resource_type in ('PUSH_DEVICE', 'SHIFT_ATTENDANCE_ALERT')),
  2::bigint,
  'device and alert changes are audited without delivery noise'
);

select * from finish();
rollback;
