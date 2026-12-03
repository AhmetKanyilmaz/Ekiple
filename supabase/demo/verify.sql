-- Read-only, transaction-failing checks. May also be run after the loader.
do $verify$
declare
  org constant uuid := 'd3000000-0000-4000-8000-000000000001';
  reset_at timestamptz;
begin
  select (settings ->> 'demo_reset_at')::timestamptz into reset_at
  from public.organizations where id = org and settings -> 'demo_managed' = 'true'::jsonb;
  if reset_at is null then raise exception 'Managed demo organization is missing'; end if;
  if (select count(*) from public.branches where organization_id = org) < 2
    or (select count(*) from public.employees where organization_id = org) < 8
    or (select count(*) from public.shift_assignments where organization_id = org) < 13
    or (select count(*) from public.attendance_sessions where organization_id = org) < 11
    or (select count(*) from public.attendance_events where organization_id = org) < 37
    or (select count(*) from public.leave_requests where organization_id = org) < 4
    or (select count(*) from public.correction_requests where organization_id = org) < 3
    or (select count(*) from public.announcements where organization_id = org) < 3
    or (select count(*) from public.employee_documents where organization_id = org) < 5
    or (select count(*) from public.timesheet_snapshots where organization_id = org) < 4 then
    raise exception 'Demo fixture coverage is incomplete; full schema reset required';
  end if;
  if (select count(*) from auth.users where raw_app_meta_data ->> 'demo_organization_id' = org::text) <> 11
    or exists (
      select 1 from auth.users u join public.organization_memberships m on m.user_id = u.id
      where m.organization_id = org and (u.raw_app_meta_data -> 'demo_managed' is distinct from 'true'::jsonb
        or u.raw_app_meta_data ->> 'demo_organization_id' is distinct from org::text or u.email !~ '@[^@]+\.invalid$')
    ) or exists(select 1 from public.employee_private_details where organization_id = org and email !~ '@[^@]+\.invalid$') then
    raise exception 'Demo identities must be managed and use only .invalid addresses';
  end if;
  if exists (
    select 1 from public.shift_assignments s where s.organization_id = org and (
      s.planned_local_date <> (s.planned_start_at at time zone 'Europe/Istanbul')::date
      or s.planned_end_at <= s.planned_start_at
      or not exists(select 1 from public.employee_branch_assignments b where b.employee_id = s.employee_id and b.branch_id = s.branch_id
        and b.start_date <= s.planned_local_date and (b.end_date is null or b.end_date >= s.planned_local_date)))
  ) then raise exception 'Demo shift dates or branch assignments are invalid'; end if;
  if exists (
    select 1 from public.attendance_sessions a left join public.shift_assignments s on s.id = a.shift_assignment_id
    where a.organization_id = org and (
      a.check_in_at > reset_at or a.check_out_at > reset_at or a.current_break_started_at > reset_at
      or a.check_out_at < a.check_in_at or a.current_break_started_at < a.check_in_at
      or (a.state = 'CHECKED_OUT' and a.net_work_seconds <> extract(epoch from (a.check_out_at - a.check_in_at))::integer - a.total_break_seconds)
      or (not a.is_unscheduled and (s.status <> 'SCHEDULED' or s.employee_id <> a.employee_id
        or s.planned_start_at <> a.planned_start_at or s.planned_end_at <> a.planned_end_at
        or a.shift_branch_mismatch <> (s.branch_id <> a.branch_id))))
  ) then raise exception 'Demo attendance timeline or projection is invalid'; end if;
  if exists (
    select 1 from public.attendance_events e join public.attendance_sessions a on a.id = e.session_id
    where e.organization_id = org and (e.occurred_at > reset_at or e.employee_id <> a.employee_id or e.occurred_at < a.check_in_at)
  ) then raise exception 'Demo attendance event timeline is invalid'; end if;
  if not exists(select 1 from public.shift_assignments where organization_id = org
    and (planned_end_at at time zone 'Europe/Istanbul')::date > planned_local_date)
    or (select count(*) from public.shift_assignments where organization_id = org and planned_start_at <= reset_at and planned_end_at > reset_at) < 2
    or (select count(*) from public.shift_assignments where organization_id = org and planned_start_at > reset_at) < 2 then
    raise exception 'Demo must include live, future, and overnight shifts';
  end if;
  if exists(select 1 from public.timesheet_snapshots where organization_id = org
    and content_hash <> encode(extensions.digest(convert_to(summary::text, 'UTF8'), 'sha256'), 'hex')) then
    raise exception 'Demo report snapshot hash is invalid';
  end if;
  if exists(
    select 1 from public.timesheet_periods p join public.attendance_sessions a
      on a.organization_id = p.organization_id and a.branch_id = p.branch_id
      and (a.check_in_at at time zone 'Europe/Istanbul')::date >= p.period_month
      and (a.check_in_at at time zone 'Europe/Istanbul')::date < (p.period_month + interval '1 month')::date
    where p.organization_id = org and p.status = 'CLOSED' and a.state <> 'CHECKED_OUT'
  ) then raise exception 'Demo closed report contains unresolved attendance'; end if;
end;
$verify$;
