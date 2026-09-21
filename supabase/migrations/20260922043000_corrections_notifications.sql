create type public.correction_request_type as enum (
  'TIME_CORRECTION',
  'MISSING_CHECKOUT',
  'ABSENCE_EXCUSE'
);

create type public.correction_request_status as enum (
  'PENDING',
  'APPROVED',
  'REJECTED'
);

create type public.notification_type as enum (
  'CORRECTION_SUBMITTED',
  'CORRECTION_APPROVED',
  'CORRECTION_REJECTED',
  'MISSING_CHECKOUT',
  'SHIFT_ASSIGNED',
  'ACCOUNT'
);

alter table public.attendance_sessions
add column has_correction boolean not null default false,
add column adjustment_version integer not null default 0;

alter table public.shift_assignments
add column absence_excused_at timestamptz,
add column absence_excused_by uuid references auth.users (id) on delete restrict,
add column absence_excuse_reason text,
add constraint shift_assignments_absence_state check (
  (absence_excused_at is null and absence_excused_by is null and absence_excuse_reason is null)
  or (
    absence_excused_at is not null
    and absence_excused_by is not null
    and char_length(btrim(absence_excuse_reason)) between 3 and 1000
  )
);

create table public.correction_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  employee_id uuid not null,
  request_type public.correction_request_type not null,
  attendance_session_id uuid,
  shift_assignment_id uuid,
  requested_check_in_at timestamptz,
  requested_check_out_at timestamptz,
  reason text not null,
  status public.correction_request_status not null default 'PENDING',
  submitted_by uuid not null references auth.users (id) on delete restrict,
  reviewed_by uuid references auth.users (id) on delete restrict,
  reviewed_at timestamptz,
  review_comment text,
  self_correction_reason text,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  constraint correction_requests_id_organization_unique unique (id, organization_id),
  constraint correction_requests_employee_tenant_fkey foreign key (employee_id, organization_id)
    references public.employees (id, organization_id) on delete restrict,
  constraint correction_requests_session_tenant_fkey foreign key (attendance_session_id, organization_id)
    references public.attendance_sessions (id, organization_id) on delete restrict,
  constraint correction_requests_shift_tenant_fkey foreign key (shift_assignment_id, organization_id)
    references public.shift_assignments (id, organization_id) on delete restrict,
  constraint correction_requests_reason_length check (char_length(btrim(reason)) between 3 and 1000),
  constraint correction_requests_review_comment_length check (
    review_comment is null or char_length(btrim(review_comment)) between 2 and 1000
  ),
  constraint correction_requests_self_reason_length check (
    self_correction_reason is null or char_length(btrim(self_correction_reason)) between 3 and 1000
  ),
  constraint correction_requests_target check (
    (
      request_type in ('TIME_CORRECTION', 'MISSING_CHECKOUT')
      and attendance_session_id is not null and shift_assignment_id is null
    )
    or (
      request_type = 'ABSENCE_EXCUSE'
      and attendance_session_id is null and shift_assignment_id is not null
      and requested_check_in_at is null and requested_check_out_at is null
    )
  ),
  constraint correction_requests_requested_times check (
    request_type = 'ABSENCE_EXCUSE'
    or requested_check_in_at is not null
    or requested_check_out_at is not null
  ),
  constraint correction_requests_review_state check (
    (status = 'PENDING' and reviewed_by is null and reviewed_at is null)
    or (status in ('APPROVED', 'REJECTED') and reviewed_by is not null and reviewed_at is not null)
  )
);

create unique index correction_requests_one_pending_target_idx
on public.correction_requests (
  employee_id,
  request_type,
  coalesce(attendance_session_id, '00000000-0000-0000-0000-000000000000'::uuid),
  coalesce(shift_assignment_id, '00000000-0000-0000-0000-000000000000'::uuid)
) where status = 'PENDING';

create index correction_requests_review_queue_idx
on public.correction_requests (organization_id, status, created_at);

create table public.attendance_adjustments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  attendance_session_id uuid not null,
  correction_request_id uuid not null,
  previous_adjustment_id uuid references public.attendance_adjustments (id) on delete restrict,
  adjustment_version integer not null,
  before_state jsonb not null,
  after_state jsonb not null,
  reason text not null,
  actor_user_id uuid not null references auth.users (id) on delete restrict,
  calculation_rule_version integer not null,
  created_at timestamptz not null default statement_timestamp(),
  constraint attendance_adjustments_session_tenant_fkey foreign key (attendance_session_id, organization_id)
    references public.attendance_sessions (id, organization_id) on delete restrict,
  constraint attendance_adjustments_request_tenant_fkey foreign key (correction_request_id, organization_id)
    references public.correction_requests (id, organization_id) on delete restrict,
  constraint attendance_adjustments_request_unique unique (correction_request_id),
  constraint attendance_adjustments_session_version_unique unique (attendance_session_id, adjustment_version),
  constraint attendance_adjustments_state_objects check (
    jsonb_typeof(before_state) = 'object' and jsonb_typeof(after_state) = 'object'
  ),
  constraint attendance_adjustments_reason_length check (char_length(btrim(reason)) between 3 and 1000),
  constraint attendance_adjustments_version_positive check (adjustment_version > 0)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  recipient_user_id uuid not null references auth.users (id) on delete restrict,
  notification_type public.notification_type not null,
  title text not null,
  body text not null,
  payload jsonb not null default '{}'::jsonb,
  deduplication_key text not null,
  read_at timestamptz,
  created_at timestamptz not null default statement_timestamp(),
  constraint notifications_dedup_unique unique (organization_id, recipient_user_id, deduplication_key),
  constraint notifications_title_length check (char_length(btrim(title)) between 2 and 160),
  constraint notifications_body_length check (char_length(btrim(body)) between 2 and 1000),
  constraint notifications_payload_object check (jsonb_typeof(payload) = 'object'),
  constraint notifications_dedup_length check (char_length(deduplication_key) between 3 and 200)
);

create index notifications_recipient_idx
on public.notifications (recipient_user_id, read_at, created_at desc);

create trigger correction_requests_set_updated_at before update on public.correction_requests
for each row execute function private.set_updated_at();
create trigger correction_requests_reject_delete before delete on public.correction_requests
for each row execute function private.reject_row_change();
create trigger attendance_adjustments_reject_change before update or delete on public.attendance_adjustments
for each row execute function private.reject_row_change();
create trigger notifications_reject_delete before delete on public.notifications
for each row execute function private.reject_row_change();

alter table public.correction_requests enable row level security;
alter table public.attendance_adjustments enable row level security;
alter table public.notifications enable row level security;

create or replace function private.correction_branch_id(
  target_session_id uuid,
  target_shift_id uuid
)
returns uuid language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select session.branch_id from public.attendance_sessions session where session.id = target_session_id),
    (select shift.branch_id from public.shift_assignments shift where shift.id = target_shift_id)
  );
$$;

create policy correction_requests_select_authorized on public.correction_requests
for select to authenticated using (
  (select private.is_employee_self(employee_id))
  or (select private.is_organization_owner(organization_id))
  or (select private.has_manager_branch_scope(
    organization_id,
    private.correction_branch_id(attendance_session_id, shift_assignment_id)
  ))
);

create policy attendance_adjustments_select_authorized on public.attendance_adjustments
for select to authenticated using (
  exists (
    select 1 from public.attendance_sessions session
    where session.id = attendance_session_id
      and private.can_read_attendance_session(
        session.organization_id, session.employee_id, session.branch_id, session.shift_assignment_id
      )
  )
);

create policy notifications_select_own on public.notifications
for select to authenticated using (recipient_user_id = (select auth.uid()));

revoke all on table public.correction_requests from anon, authenticated;
revoke all on table public.attendance_adjustments from anon, authenticated;
revoke all on table public.notifications from anon, authenticated;
grant select on table public.correction_requests to authenticated;
grant select on table public.attendance_adjustments to authenticated;
grant select on table public.notifications to authenticated;

create or replace function private.notify_correction_reviewers(
  target_organization_id uuid,
  target_branch_id uuid,
  target_request_id uuid
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (
    organization_id, recipient_user_id, notification_type, title, body,
    payload, deduplication_key
  )
  select distinct target_organization_id, membership.user_id, 'CORRECTION_SUBMITTED'::public.notification_type,
    'Yeni inceleme talebi', 'Bir çalışan incelemeniz için yeni bir talep gönderdi.',
    jsonb_build_object('correctionRequestId', target_request_id),
    'correction-submitted:' || target_request_id::text
  from public.organization_memberships membership
  where membership.organization_id = target_organization_id
    and membership.status = 'ACTIVE'
    and (
      membership.role = 'OWNER'
      or (
        membership.role = 'MANAGER'
        and exists (
          select 1 from public.manager_branch_assignments assignment
          where assignment.manager_membership_id = membership.id
            and assignment.branch_id = target_branch_id
            and assignment.start_date <= private.organization_local_date(target_organization_id)
            and (assignment.end_date is null or assignment.end_date >= private.organization_local_date(target_organization_id))
        )
      )
    )
  on conflict do nothing;
end;
$$;

create or replace function public.submit_correction_request(
  p_request_type public.correction_request_type,
  p_attendance_session_id uuid,
  p_shift_assignment_id uuid,
  p_requested_check_in_at timestamptz,
  p_requested_check_out_at timestamptz,
  p_reason text
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  target_organization_id uuid;
  target_employee_id uuid;
  target_branch_id uuid;
  target_request_id uuid;
  caller_employee_id uuid;
begin
  if p_request_type = 'ABSENCE_EXCUSE' then
    select shift.organization_id, shift.employee_id, shift.branch_id
    into target_organization_id, target_employee_id, target_branch_id
    from public.shift_assignments shift
    where shift.id = p_shift_assignment_id and shift.status = 'SCHEDULED';
    if p_attendance_session_id is not null then
      raise exception using errcode = '22023', message = 'absence request must target only a shift';
    end if;
  else
    select session.organization_id, session.employee_id, session.branch_id
    into target_organization_id, target_employee_id, target_branch_id
    from public.attendance_sessions session
    where session.id = p_attendance_session_id
      and session.state in ('CHECKED_OUT', 'MISSING_CHECKOUT');
    if p_shift_assignment_id is not null then
      raise exception using errcode = '22023', message = 'time request must target only a session';
    end if;
  end if;

  if target_employee_id is null then
    raise exception using errcode = 'P0002', message = 'correction target not found';
  end if;

  select employee.id into caller_employee_id
  from public.employees employee
  join public.organization_memberships membership on membership.id = employee.membership_id
  where membership.user_id = (select auth.uid())
    and membership.status = 'ACTIVE'
    and employee.organization_id = target_organization_id;

  if caller_employee_id is distinct from target_employee_id
    and not private.is_organization_owner(target_organization_id)
    and not private.has_manager_branch_scope(target_organization_id, target_branch_id) then
    raise exception using errcode = '42501', message = 'not authorized to submit correction';
  end if;

  insert into public.correction_requests (
    organization_id, employee_id, request_type, attendance_session_id,
    shift_assignment_id, requested_check_in_at, requested_check_out_at,
    reason, submitted_by
  ) values (
    target_organization_id, target_employee_id, p_request_type,
    p_attendance_session_id, p_shift_assignment_id, p_requested_check_in_at,
    p_requested_check_out_at, btrim(p_reason), (select auth.uid())
  ) returning id into target_request_id;

  perform private.notify_correction_reviewers(
    target_organization_id, target_branch_id, target_request_id
  );
  return target_request_id;
end;
$$;

create or replace function public.review_correction_request(
  p_request_id uuid,
  p_decision public.correction_request_status,
  p_review_comment text,
  p_self_correction_reason text
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target_request public.correction_requests%rowtype;
  target_session public.attendance_sessions%rowtype;
  target_branch_id uuid;
  reviewer_employee_id uuid;
  target_employee_user_id uuid;
  before_projection jsonb;
  after_projection jsonb;
  new_check_in timestamptz;
  new_check_out timestamptz;
  new_version integer;
  previous_adjustment uuid;
  late_seconds integer;
  late_beyond integer;
  early_seconds integer;
  early_beyond integer;
  late_tolerance integer;
  early_tolerance integer;
begin
  if p_decision not in ('APPROVED', 'REJECTED') then
    raise exception using errcode = '22023', message = 'decision must be APPROVED or REJECTED';
  end if;
  select * into target_request from public.correction_requests
  where id = p_request_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'request not found'; end if;
  if target_request.status <> 'PENDING' then
    raise exception using errcode = '23514', message = 'request already reviewed';
  end if;

  target_branch_id := private.correction_branch_id(
    target_request.attendance_session_id, target_request.shift_assignment_id
  );
  if not private.is_organization_owner(target_request.organization_id)
    and not private.has_manager_branch_scope(target_request.organization_id, target_branch_id) then
    raise exception using errcode = '42501', message = 'not authorized to review correction';
  end if;

  select employee.id into reviewer_employee_id
  from public.employees employee
  join public.organization_memberships membership on membership.id = employee.membership_id
  where membership.user_id = (select auth.uid())
    and employee.organization_id = target_request.organization_id;
  if reviewer_employee_id = target_request.employee_id then
    if not private.is_organization_owner(target_request.organization_id) then
      raise exception using errcode = '42501', message = 'manager cannot review own correction';
    end if;
    if p_self_correction_reason is null or char_length(btrim(p_self_correction_reason)) < 3 then
      raise exception using errcode = '22023', message = 'owner self-correction reason is required';
    end if;
  end if;

  if p_decision = 'APPROVED' and target_request.request_type = 'ABSENCE_EXCUSE' then
    if exists (
      select 1 from public.attendance_sessions session
      where session.shift_assignment_id = target_request.shift_assignment_id
    ) then
      raise exception using errcode = '23514', message = 'attended shift cannot be excused as absence';
    end if;
    update public.shift_assignments set
      absence_excused_at = statement_timestamp(),
      absence_excused_by = (select auth.uid()),
      absence_excuse_reason = target_request.reason
    where id = target_request.shift_assignment_id;
  elsif p_decision = 'APPROVED' then
    select * into target_session from public.attendance_sessions
    where id = target_request.attendance_session_id for update;
    new_check_in := coalesce(target_request.requested_check_in_at, target_session.check_in_at);
    new_check_out := coalesce(target_request.requested_check_out_at, target_session.check_out_at);
    if new_check_out is null or new_check_out <= new_check_in then
      raise exception using errcode = '22023', message = 'corrected checkout must be after check-in';
    end if;

    before_projection := jsonb_build_object(
      'checkInAt', target_session.check_in_at,
      'checkOutAt', target_session.check_out_at,
      'state', target_session.state,
      'netWorkSeconds', target_session.net_work_seconds,
      'lateBeyondToleranceSeconds', target_session.late_beyond_tolerance_seconds,
      'earlyDepartureBeyondToleranceSeconds', target_session.early_departure_beyond_tolerance_seconds
    );
    late_seconds := case when target_session.planned_start_at is null then null
      else greatest(0, extract(epoch from (new_check_in - target_session.planned_start_at))::integer) end;
    late_tolerance := coalesce((target_session.plan_snapshot ->> 'lateToleranceMinutes')::integer, 0) * 60;
    late_beyond := case when late_seconds is null then null else greatest(0, late_seconds - late_tolerance) end;
    early_seconds := case when target_session.planned_end_at is null then null
      else greatest(0, extract(epoch from (target_session.planned_end_at - new_check_out))::integer) end;
    early_tolerance := coalesce((target_session.plan_snapshot ->> 'earlyDepartureToleranceMinutes')::integer, 0) * 60;
    early_beyond := case when early_seconds is null then null else greatest(0, early_seconds - early_tolerance) end;
    new_version := target_session.adjustment_version + 1;

    update public.attendance_sessions set
      state = 'CHECKED_OUT', check_in_at = new_check_in, check_out_at = new_check_out,
      current_break_started_at = null,
      net_work_seconds = greatest(0, extract(epoch from (new_check_out - new_check_in))::integer - total_break_seconds),
      potential_missing_checkout = false, has_correction = true,
      adjustment_version = new_version,
      late_deviation_seconds = late_seconds, late_beyond_tolerance_seconds = late_beyond,
      early_departure_deviation_seconds = early_seconds,
      early_departure_beyond_tolerance_seconds = early_beyond
    where id = target_session.id;

    select adjustment.id into previous_adjustment
    from public.attendance_adjustments adjustment
    where adjustment.attendance_session_id = target_session.id
    order by adjustment.adjustment_version desc limit 1;
    select jsonb_build_object(
      'checkInAt', session.check_in_at,
      'checkOutAt', session.check_out_at,
      'state', session.state,
      'netWorkSeconds', session.net_work_seconds,
      'lateBeyondToleranceSeconds', session.late_beyond_tolerance_seconds,
      'earlyDepartureBeyondToleranceSeconds', session.early_departure_beyond_tolerance_seconds
    ) into after_projection from public.attendance_sessions session where session.id = target_session.id;

    insert into public.attendance_adjustments (
      organization_id, attendance_session_id, correction_request_id,
      previous_adjustment_id, adjustment_version, before_state, after_state,
      reason, actor_user_id, calculation_rule_version
    ) values (
      target_request.organization_id, target_session.id, target_request.id,
      previous_adjustment, new_version, before_projection, after_projection,
      target_request.reason, (select auth.uid()), target_session.calculation_rule_version
    );
  end if;

  update public.correction_requests set
    status = p_decision, reviewed_by = (select auth.uid()), reviewed_at = statement_timestamp(),
    review_comment = nullif(btrim(p_review_comment), ''),
    self_correction_reason = nullif(btrim(p_self_correction_reason), '')
  where id = target_request.id;

  select membership.user_id into target_employee_user_id
  from public.employees employee
  join public.organization_memberships membership on membership.id = employee.membership_id
  where employee.id = target_request.employee_id;
  if target_employee_user_id is not null then
    insert into public.notifications (
      organization_id, recipient_user_id, notification_type, title, body,
      payload, deduplication_key
    ) values (
      target_request.organization_id, target_employee_user_id,
      case when p_decision = 'APPROVED' then 'CORRECTION_APPROVED'::public.notification_type else 'CORRECTION_REJECTED'::public.notification_type end,
      case when p_decision = 'APPROVED' then 'Talebiniz onaylandı' else 'Talebiniz reddedildi' end,
      coalesce(nullif(btrim(p_review_comment), ''), 'Talebiniz yönetici tarafından incelendi.'),
      jsonb_build_object('correctionRequestId', target_request.id),
      'correction-reviewed:' || target_request.id::text
    ) on conflict do nothing;
  end if;

  insert into public.audit_logs (
    organization_id, actor_user_id, actor_type, action, resource_type,
    resource_id, request_id, before_state, after_state
  ) values (
    target_request.organization_id, (select auth.uid()), 'USER',
    case when reviewer_employee_id = target_request.employee_id then 'SELF_CORRECTION_REVIEWED' else 'CORRECTION_REVIEWED' end,
    'correction_requests', target_request.id, gen_random_uuid()::text,
    jsonb_build_object('status', 'PENDING'),
    jsonb_build_object('status', p_decision, 'selfCorrectionReason', p_self_correction_reason)
  );
end;
$$;

create or replace function public.mark_notification_read(p_notification_id uuid)
returns void language sql security definer set search_path = '' as $$
  update public.notifications
  set read_at = coalesce(read_at, statement_timestamp())
  where id = p_notification_id and recipient_user_id = (select auth.uid());
$$;

revoke all on function private.correction_branch_id(uuid, uuid) from public;
revoke all on function private.notify_correction_reviewers(uuid, uuid, uuid) from public;
revoke all on function public.submit_correction_request(public.correction_request_type, uuid, uuid, timestamptz, timestamptz, text) from public;
revoke all on function public.review_correction_request(uuid, public.correction_request_status, text, text) from public;
revoke all on function public.mark_notification_read(uuid) from public;
grant execute on function public.submit_correction_request(public.correction_request_type, uuid, uuid, timestamptz, timestamptz, text) to authenticated;
grant execute on function public.review_correction_request(uuid, public.correction_request_status, text, text) to authenticated;
grant execute on function public.mark_notification_read(uuid) to authenticated;
grant execute on function private.correction_branch_id(uuid, uuid) to authenticated;
