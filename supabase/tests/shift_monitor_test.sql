begin;

create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at)
select
  ('b1000000-0000-4000-8000-' || lpad(value::text, 12, '0'))::uuid,
  'shift-monitor-' || value || '@test.invalid',
  '{}'::jsonb,
  statement_timestamp()
from generate_series(1, 10) value;

insert into public.organizations (id, name, created_by) values
  ('b2000000-0000-4000-8000-000000000001', 'Shift Monitor Org', 'b1000000-0000-4000-8000-000000000001');

insert into public.organization_memberships (id, organization_id, user_id, role, status, activated_at)
select
  ('b3000000-0000-4000-8000-' || lpad(value::text, 12, '0'))::uuid,
  'b2000000-0000-4000-8000-000000000001',
  ('b1000000-0000-4000-8000-' || lpad(value::text, 12, '0'))::uuid,
  case when value = 1 then 'OWNER'::public.membership_role
       when value = 2 then 'MANAGER'::public.membership_role
       else 'EMPLOYEE'::public.membership_role end,
  'ACTIVE', statement_timestamp()
from generate_series(1, 10) value;

insert into public.branches (id, organization_id, name, created_by) values
  ('b4000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-000000000001', 'Monitor Branch', 'b1000000-0000-4000-8000-000000000001');

insert into public.manager_branch_assignments (
  organization_id, manager_membership_id, branch_id, start_date, created_by
) values (
  'b2000000-0000-4000-8000-000000000001', 'b3000000-0000-4000-8000-000000000002',
  'b4000000-0000-4000-8000-000000000001', '2026-01-01', 'b1000000-0000-4000-8000-000000000001'
);

insert into public.employees (
  id, organization_id, membership_id, full_name, employee_number,
  employment_start_date, status, deactivated_at, created_by
)
select
  ('b5000000-0000-4000-8000-' || lpad(value::text, 12, '0'))::uuid,
  'b2000000-0000-4000-8000-000000000001',
  ('b3000000-0000-4000-8000-' || lpad(value::text, 12, '0'))::uuid,
  'Monitor Employee ' || value,
  'SM-' || value,
  '2026-01-01',
  case when value = 9 then 'INACTIVE'::public.employee_status else 'ACTIVE'::public.employee_status end,
  case when value = 9 then '2026-10-15 12:00:00+03'::timestamptz else null end,
  'b1000000-0000-4000-8000-000000000001'
from generate_series(3, 10) value;

insert into public.employee_branch_assignments (
  organization_id, employee_id, branch_id, assignment_type, start_date, created_by
)
select
  'b2000000-0000-4000-8000-000000000001',
  ('b5000000-0000-4000-8000-' || lpad(value::text, 12, '0'))::uuid,
  'b4000000-0000-4000-8000-000000000001', 'PRIMARY', '2026-01-01',
  'b1000000-0000-4000-8000-000000000001'
from generate_series(3, 10) value;

insert into public.shift_assignments (
  id, organization_id, employee_id, branch_id, planned_local_date,
  planned_start_at, planned_end_at, plan_snapshot, status, cancelled_at,
  cancelled_by, absence_excused_at, absence_excused_by, created_by
) values
  ('b6000000-0000-4000-8000-000000000003', 'b2000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000003', 'b4000000-0000-4000-8000-000000000001', '2026-10-16', '2026-10-16 10:00:00+03', '2026-10-16 18:00:00+03', '{"name":"Reminder","lateToleranceMinutes":5}'::jsonb, 'SCHEDULED', null, null, null, null, 'b1000000-0000-4000-8000-000000000001'),
  ('b6000000-0000-4000-8000-000000000004', 'b2000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000004', 'b4000000-0000-4000-8000-000000000001', '2026-10-16', '2026-10-16 08:50:00+03', '2026-10-16 17:00:00+03', '{"name":"Late","lateToleranceMinutes":5}'::jsonb, 'SCHEDULED', null, null, null, null, 'b1000000-0000-4000-8000-000000000001'),
  ('b6000000-0000-4000-8000-000000000005', 'b2000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000005', 'b4000000-0000-4000-8000-000000000001', '2026-10-16', '2026-10-16 08:40:00+03', '2026-10-16 17:00:00+03', '{"name":"Cancel","lateToleranceMinutes":5}'::jsonb, 'SCHEDULED', null, null, null, null, 'b1000000-0000-4000-8000-000000000001'),
  ('b6000000-0000-4000-8000-000000000006', 'b2000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000006', 'b4000000-0000-4000-8000-000000000001', '2026-10-16', '2026-10-16 08:30:00+03', '2026-10-16 17:00:00+03', '{"name":"Leave","lateToleranceMinutes":5}'::jsonb, 'SCHEDULED', null, null, null, null, 'b1000000-0000-4000-8000-000000000001'),
  ('b6000000-0000-4000-8000-000000000007', 'b2000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000007', 'b4000000-0000-4000-8000-000000000001', '2026-10-16', '2026-10-16 10:01:00+03', '2026-10-16 18:00:00+03', '{"name":"Future","lateToleranceMinutes":5}'::jsonb, 'SCHEDULED', null, null, null, null, 'b1000000-0000-4000-8000-000000000001'),
  ('b6000000-0000-4000-8000-000000000008', 'b2000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000008', 'b4000000-0000-4000-8000-000000000001', '2026-10-16', '2026-10-16 10:00:00+03', '2026-10-16 18:00:00+03', '{"name":"Cancelled","lateToleranceMinutes":5}'::jsonb, 'CANCELLED', '2026-10-16 08:00:00+03', 'b1000000-0000-4000-8000-000000000001', null, null, 'b1000000-0000-4000-8000-000000000001'),
  ('b6000000-0000-4000-8000-000000000009', 'b2000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000009', 'b4000000-0000-4000-8000-000000000001', '2026-10-16', '2026-10-16 10:00:00+03', '2026-10-16 18:00:00+03', '{"name":"Inactive","lateToleranceMinutes":5}'::jsonb, 'SCHEDULED', null, null, null, null, 'b1000000-0000-4000-8000-000000000001'),
  ('b6000000-0000-4000-8000-000000000010', 'b2000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000010', 'b4000000-0000-4000-8000-000000000001', '2026-10-16', '2026-10-16 08:20:00+03', '2026-10-16 17:00:00+03', '{"name":"Excused","lateToleranceMinutes":5}'::jsonb, 'SCHEDULED', null, null, '2026-10-15 12:00:00+03', 'b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001');

insert into public.leave_requests (
  organization_id, employee_id, branch_id, leave_type, start_date, end_date,
  reason, status, submitted_by, reviewed_by, reviewed_at, review_comment
) values (
  'b2000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000006',
  'b4000000-0000-4000-8000-000000000001', 'SICK', '2026-10-16', '2026-10-16',
  'Medical report', 'APPROVED', 'b1000000-0000-4000-8000-000000000006',
  'b1000000-0000-4000-8000-000000000002', '2026-10-15 12:00:00+03', 'Approved'
);

select is(
  (public.run_shift_monitor('2026-10-16 09:00:00+03'::timestamptz) ->> 'remindersCreated')::integer,
  1,
  'shift exactly 60 minutes away creates one reminder'
);
select is(
  (select count(*) from public.notifications where notification_type = 'SHIFT_REMINDER'),
  1::bigint,
  'future, cancelled, and inactive shifts do not create reminders'
);
select is(
  (select recipient_user_id from public.notifications where notification_type = 'SHIFT_REMINDER'),
  'b1000000-0000-4000-8000-000000000003'::uuid,
  'reminder is addressed to the scheduled employee'
);
select is(
  (select count(*) from public.shift_attendance_alerts where status = 'NO_SHOW_PENDING'),
  2::bigint,
  'late shifts create alerts while approved leave suppresses one'
);
select is(
  (select count(*) from public.notifications where notification_type = 'NO_SHOW'),
  4::bigint,
  'owner and scoped manager receive each no-show notification'
);
select is(
  (public.run_shift_monitor('2026-10-16 09:00:30+03'::timestamptz) ->> 'remindersCreated')::integer,
  0,
  'repeated run does not duplicate reminders'
);
select is(
  (public.run_shift_monitor('2026-10-16 09:00:30+03'::timestamptz) ->> 'noShowsCreated')::integer,
  0,
  'repeated run does not duplicate alerts'
);
select is(
  (select count(*) from public.notifications where notification_type in ('SHIFT_REMINDER', 'NO_SHOW')),
  5::bigint,
  'repeated run creates no duplicate monitor notifications'
);

insert into public.attendance_sessions (
  organization_id, employee_id, branch_id, shift_assignment_id, state,
  check_in_at, planned_start_at, planned_end_at, plan_snapshot, is_unscheduled
) values (
  'b2000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000004',
  'b4000000-0000-4000-8000-000000000001', 'b6000000-0000-4000-8000-000000000004',
  'WORKING', '2026-10-16 09:01:00+03', '2026-10-16 08:50:00+03',
  '2026-10-16 17:00:00+03', '{"name":"Late","lateToleranceMinutes":5}'::jsonb, false
);

select is(
  (select status::text from public.shift_attendance_alerts where shift_assignment_id = 'b6000000-0000-4000-8000-000000000004'),
  'ARRIVED_LATE',
  'late check-in immediately resolves the pending alert as arrived late'
);

update public.shift_assignments set
  status = 'CANCELLED',
  cancelled_at = '2026-10-16 09:02:00+03',
  cancelled_by = 'b1000000-0000-4000-8000-000000000001'
where id = 'b6000000-0000-4000-8000-000000000005';

select is(
  (select status::text from public.shift_attendance_alerts where shift_assignment_id = 'b6000000-0000-4000-8000-000000000005'),
  'RESOLVED',
  'shift cancellation resolves the pending alert'
);
select ok(
  (select resolved_at is not null from public.shift_attendance_alerts where shift_assignment_id = 'b6000000-0000-4000-8000-000000000005'),
  'resolved alert retains its resolution time'
);
select is(
  (select count(*) from public.shift_attendance_alerts where employee_id = 'b5000000-0000-4000-8000-000000000006'),
  0::bigint,
  'approved leave prevents an alert'
);
select is(
  (select count(*) from public.shift_attendance_alerts where employee_id = 'b5000000-0000-4000-8000-000000000010'),
  0::bigint,
  'an absence excused before detection prevents an alert'
);
select is(
  (select count(*) from public.notifications where recipient_user_id = 'b1000000-0000-4000-8000-000000000009' and notification_type = 'SHIFT_REMINDER'),
  0::bigint,
  'inactive employee receives no reminder'
);
select is(
  (select count(*) from public.notifications where recipient_user_id = 'b1000000-0000-4000-8000-000000000008' and notification_type = 'SHIFT_REMINDER'),
  0::bigint,
  'cancelled shift receives no reminder'
);
select is(
  (select count(*) from public.notifications where recipient_user_id = 'b1000000-0000-4000-8000-000000000007' and notification_type = 'SHIFT_REMINDER'),
  0::bigint,
  'shift outside the 60-minute window receives no reminder'
);

select * from finish();
rollback;
