begin;
create extension if not exists pgtap with schema extensions;
select exists(select 1 from public.organizations where id = 'd3000000-0000-4000-8000-000000000001') as demo_loaded \gset
\if :demo_loaded
select set_config('app.demo_reset_at', '2026-12-03T20:59:00Z', true);
create function pg_temp.demo_uuid(category integer, ordinal integer)
returns uuid language sql immutable as $$
  select ('d3000000-0000-4000-8000-' || lpad((category * 1000 + ordinal)::text, 12, '0'))::uuid;
$$;

select plan(37);
select is((select count(*) from public.organizations where id = pg_temp.demo_uuid(0, 1)), 1::bigint, 'one demo organization');
select is((select count(*) from public.branches where organization_id = pg_temp.demo_uuid(0, 1)), 2::bigint, 'exactly two demo branches');
select is((select array_agg(name order by name) from public.branches where organization_id = pg_temp.demo_uuid(0, 1)), array['Beşiktaş', 'Kadıköy']::text[], 'named Istanbul branches');
select is((select count(*) from public.organization_memberships where organization_id = pg_temp.demo_uuid(0, 1) and role = 'OWNER'), 1::bigint, 'one owner');
select is((select count(*) from public.organization_memberships where organization_id = pg_temp.demo_uuid(0, 1) and role = 'MANAGER'), 2::bigint, 'two managers');
select is((select count(*) from public.employees where organization_id = pg_temp.demo_uuid(0, 1)), 8::bigint, 'eight employees');
select ok(exists(select 1 from public.manager_branch_assignments where organization_id = pg_temp.demo_uuid(0, 1) group by manager_membership_id having count(distinct branch_id) = 2), 'multi-branch manager');
select ok(exists(select 1 from public.employee_branch_assignments where organization_id = pg_temp.demo_uuid(0, 1) and assignment_type = 'SUPPORT'), 'cross-branch employee support');
select is((select count(*) from public.shift_templates where organization_id = pg_temp.demo_uuid(0, 1)), 3::bigint, 'day and overnight templates');
select is((select count(*) from public.shift_assignments where organization_id = pg_temp.demo_uuid(0, 1)), 13::bigint, 'thirteen past/current/future shifts');
select ok(exists(select 1 from public.shift_assignments where organization_id = pg_temp.demo_uuid(0, 1) and (planned_end_at at time zone 'Europe/Istanbul')::date > planned_local_date), 'overnight shift crosses dates');
select is((select count(*) from public.shift_assignments where organization_id = pg_temp.demo_uuid(0, 1) and planned_start_at <= current_setting('app.demo_reset_at')::timestamptz and planned_end_at > current_setting('app.demo_reset_at')::timestamptz), 2::bigint, 'two live shifts even at 23:59 Istanbul');
select is((select count(*) from public.shift_assignments where organization_id = pg_temp.demo_uuid(0, 1) and planned_start_at > current_setting('app.demo_reset_at')::timestamptz), 2::bigint, 'two future shifts');
select is((select count(*) from public.attendance_sessions where organization_id = pg_temp.demo_uuid(0, 1)), 11::bigint, 'eleven attendance sessions');
select ok(exists(select 1 from public.attendance_sessions where organization_id = pg_temp.demo_uuid(0, 1) and late_beyond_tolerance_seconds > 0), 'late attendance');
select ok(exists(select 1 from public.attendance_sessions where organization_id = pg_temp.demo_uuid(0, 1) and early_departure_beyond_tolerance_seconds > 0), 'early departure');
select ok(exists(select 1 from public.attendance_sessions where organization_id = pg_temp.demo_uuid(0, 1) and check_out_at > planned_end_at), 'overtime');
select ok(exists(select 1 from public.attendance_sessions where organization_id = pg_temp.demo_uuid(0, 1) and break_duration_exceeded), 'exceeded break');
select ok(exists(select 1 from public.attendance_sessions where organization_id = pg_temp.demo_uuid(0, 1) and state = 'MISSING_CHECKOUT'), 'missing checkout');
select ok(exists(select 1 from public.attendance_sessions where organization_id = pg_temp.demo_uuid(0, 1) and shift_branch_mismatch), 'branch mismatch');
select ok(exists(select 1 from public.attendance_sessions where organization_id = pg_temp.demo_uuid(0, 1) and is_unscheduled), 'unscheduled attendance');
select ok(exists(select 1 from public.shift_assignments s where organization_id = pg_temp.demo_uuid(0, 1) and planned_end_at < current_setting('app.demo_reset_at')::timestamptz and not exists(select 1 from public.attendance_sessions a where a.shift_assignment_id = s.id)), 'past no-show');
select is((select count(*) from public.attendance_events where organization_id = pg_temp.demo_uuid(0, 1)), 37::bigint, 'complete attendance event timelines');
select is((select count(distinct status) from public.leave_requests where organization_id = pg_temp.demo_uuid(0, 1)), 4::bigint, 'all four leave states');
select is((select count(*) from public.leave_balance_transactions where organization_id = pg_temp.demo_uuid(0, 1)), 11::bigint, 'opening balances, approval debits, restoration');
select is((select count(distinct status) from public.correction_requests where organization_id = pg_temp.demo_uuid(0, 1)), 3::bigint, 'all correction states');
select is((select count(*) from public.attendance_adjustments where organization_id = pg_temp.demo_uuid(0, 1)), 1::bigint, 'approved correction audit projection');
select is((select count(*) from public.announcements where organization_id = pg_temp.demo_uuid(0, 1)), 3::bigint, 'organization, branch, and expired announcements');
select is((select count(distinct (read_at is null)) from public.announcement_recipients where organization_id = pg_temp.demo_uuid(0, 1)), 2::bigint, 'announcement read and unread states');
select is((select count(*) from public.employee_documents where organization_id = pg_temp.demo_uuid(0, 1)), 5::bigint, 'current, expiring, expired, and superseded documents');
select is((select count(distinct (read_at is null)) from public.notifications where organization_id = pg_temp.demo_uuid(0, 1)), 2::bigint, 'notification read and unread states');
select is((select count(*) from public.qr_entry_points where organization_id = pg_temp.demo_uuid(0, 1)), 2::bigint, 'two QR entry points');
select ok(exists(select 1 from public.timesheet_periods where organization_id = pg_temp.demo_uuid(0, 1) and status = 'CLOSED'), 'closed report history');
select ok(exists(select 1 from public.timesheet_snapshots where organization_id = pg_temp.demo_uuid(0, 1)), 'report snapshots');
select is((select count(*) from auth.users where raw_app_meta_data ->> 'demo_organization_id' = pg_temp.demo_uuid(0, 1)::text and (email !~ '@[^@]+\.invalid$' or raw_app_meta_data -> 'demo_managed' is distinct from 'true'::jsonb)), 0::bigint, 'all demo Auth identities are marked and synthetic');
select is((select count(*) from public.employee_private_details where organization_id = pg_temp.demo_uuid(0, 1) and email !~ '@[^@]+\.invalid$'), 0::bigint, 'all employee addresses are synthetic');

select is((select count(*) from public.attendance_sessions where organization_id = pg_temp.demo_uuid(0, 1) and (check_in_at > current_setting('app.demo_reset_at')::timestamptz or check_out_at > current_setting('app.demo_reset_at')::timestamptz or current_break_started_at > current_setting('app.demo_reset_at')::timestamptz or check_out_at < check_in_at)), 0::bigint, 'attendance remains valid at the near-midnight acceptance timestamp');

select * from finish();
\else
select '1..0 # SKIP Optional demo fixtures are absent; load twice with DEMO_RESET_AT=2026-12-03T20:59:00Z to run this acceptance test';
\endif
rollback;
