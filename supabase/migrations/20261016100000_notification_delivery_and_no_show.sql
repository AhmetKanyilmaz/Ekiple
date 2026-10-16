alter type public.notification_type add value if not exists 'SHIFT_REMINDER';
alter type public.notification_type add value if not exists 'NO_SHOW';
alter type public.notification_type add value if not exists 'ANNOUNCEMENT';
alter type public.notification_type add value if not exists 'DOCUMENT_EXPIRING';

create type public.push_device_platform as enum ('IOS', 'ANDROID');
create type public.push_delivery_status as enum (
  'PENDING',
  'PROCESSING',
  'DELIVERED',
  'RETRY',
  'FAILED'
);
create type public.shift_attendance_alert_status as enum (
  'NO_SHOW_PENDING',
  'ARRIVED_LATE',
  'RESOLVED'
);

alter table public.notifications
add constraint notifications_id_organization_unique unique (id, organization_id);

create table public.push_devices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  user_id uuid not null references auth.users (id) on delete restrict,
  platform public.push_device_platform not null,
  expo_push_token text not null,
  device_label text,
  last_seen_at timestamptz not null default statement_timestamp(),
  revoked_at timestamptz,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  constraint push_devices_id_organization_unique unique (id, organization_id),
  constraint push_devices_token_unique unique (expo_push_token),
  constraint push_devices_token_length check (
    char_length(expo_push_token) between 20 and 255
  ),
  constraint push_devices_label_length check (
    device_label is null or char_length(btrim(device_label)) between 1 and 120
  )
);

create index push_devices_user_active_idx
on public.push_devices (organization_id, user_id, last_seen_at desc)
where revoked_at is null;

create table public.notification_push_deliveries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  notification_id uuid not null,
  push_device_id uuid not null,
  status public.push_delivery_status not null default 'PENDING',
  attempt_count integer not null default 0,
  next_attempt_at timestamptz not null default statement_timestamp(),
  claim_token uuid,
  claim_expires_at timestamptz,
  provider_ticket text,
  last_error text,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  constraint notification_push_deliveries_notification_fkey foreign key (
    notification_id, organization_id
  ) references public.notifications (id, organization_id) on delete restrict,
  constraint notification_push_deliveries_device_fkey foreign key (
    push_device_id, organization_id
  ) references public.push_devices (id, organization_id) on delete restrict,
  constraint notification_push_deliveries_pair_unique unique (
    notification_id, push_device_id
  ),
  constraint notification_push_deliveries_attempt_count check (attempt_count >= 0),
  constraint notification_push_deliveries_ticket_length check (
    provider_ticket is null or char_length(provider_ticket) <= 500
  ),
  constraint notification_push_deliveries_error_length check (
    last_error is null or char_length(last_error) <= 1000
  ),
  constraint notification_push_deliveries_claim_state check (
    (status = 'PROCESSING' and claim_token is not null and claim_expires_at is not null)
    or (status <> 'PROCESSING' and claim_token is null and claim_expires_at is null)
  )
);

create index notification_push_deliveries_queue_idx
on public.notification_push_deliveries (status, next_attempt_at, claim_expires_at)
where status in ('PENDING', 'RETRY', 'PROCESSING');

create table public.shift_attendance_alerts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  shift_assignment_id uuid not null,
  employee_id uuid not null,
  branch_id uuid not null,
  status public.shift_attendance_alert_status not null default 'NO_SHOW_PENDING',
  detected_at timestamptz not null,
  resolved_at timestamptz,
  resolution_reason text,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  constraint shift_attendance_alerts_shift_unique unique (shift_assignment_id),
  constraint shift_attendance_alerts_shift_tenant_fkey foreign key (
    shift_assignment_id, organization_id
  ) references public.shift_assignments (id, organization_id) on delete restrict,
  constraint shift_attendance_alerts_employee_tenant_fkey foreign key (
    employee_id, organization_id
  ) references public.employees (id, organization_id) on delete restrict,
  constraint shift_attendance_alerts_branch_tenant_fkey foreign key (
    branch_id, organization_id
  ) references public.branches (id, organization_id) on delete restrict,
  constraint shift_attendance_alerts_resolution_state check (
    (status = 'NO_SHOW_PENDING' and resolved_at is null and resolution_reason is null)
    or (
      status in ('ARRIVED_LATE', 'RESOLVED')
      and resolved_at is not null
      and resolution_reason is not null
      and char_length(btrim(resolution_reason)) between 3 and 200
    )
  )
);

create index shift_attendance_alerts_branch_status_idx
on public.shift_attendance_alerts (organization_id, branch_id, status, detected_at desc);

create or replace function private.validate_push_device_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.organization_id is distinct from old.organization_id
    or new.user_id is distinct from old.user_id
    or new.created_at is distinct from old.created_at then
    raise exception using errcode = '23514', message = 'push device ownership is immutable';
  end if;
  return new;
end;
$$;

create or replace function private.validate_shift_attendance_alert_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.organization_id is distinct from old.organization_id
    or new.shift_assignment_id is distinct from old.shift_assignment_id
    or new.employee_id is distinct from old.employee_id
    or new.branch_id is distinct from old.branch_id
    or new.detected_at is distinct from old.detected_at
    or new.created_at is distinct from old.created_at then
    raise exception using errcode = '23514', message = 'shift alert identity is immutable';
  end if;
  return new;
end;
$$;

create or replace function private.write_notification_operations_audit_log()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  target_organization_id uuid := coalesce(new.organization_id, old.organization_id);
  target_resource_id uuid := coalesce(new.id, old.id);
  target_resource_type text;
  target_before jsonb;
  target_after jsonb;
begin
  if tg_table_name = 'push_devices' then
    target_resource_type := 'PUSH_DEVICE';
    if tg_op = 'UPDATE' then
      target_before := jsonb_build_object(
        'platform', old.platform,
        'deviceLabel', old.device_label,
        'revokedAt', old.revoked_at
      );
    end if;
    target_after := jsonb_build_object(
      'platform', new.platform,
      'deviceLabel', new.device_label,
      'revokedAt', new.revoked_at
    );
  else
    target_resource_type := 'SHIFT_ATTENDANCE_ALERT';
    if tg_op = 'UPDATE' then
      target_before := jsonb_build_object('status', old.status);
    end if;
    target_after := jsonb_build_object(
      'shiftAssignmentId', new.shift_assignment_id,
      'branchId', new.branch_id,
      'status', new.status
    );
  end if;

  insert into public.audit_logs (
    organization_id,
    actor_user_id,
    actor_type,
    action,
    resource_type,
    resource_id,
    request_id,
    before_state,
    after_state
  ) values (
    target_organization_id,
    (select auth.uid()),
    case when (select auth.uid()) is null then 'SYSTEM' else 'USER' end,
    upper(tg_op) || '_' || target_resource_type,
    target_resource_type,
    target_resource_id,
    coalesce(nullif(current_setting('request.headers', true)::jsonb ->> 'x-request-id', ''), 'database'),
    target_before,
    target_after
  );

  return new;
end;
$$;

revoke all on function private.validate_push_device_update() from public;
revoke all on function private.validate_shift_attendance_alert_update() from public;
revoke all on function private.write_notification_operations_audit_log() from public;

create trigger push_devices_set_updated_at
before update on public.push_devices
for each row execute function private.set_updated_at();
create trigger push_devices_validate_update
before update on public.push_devices
for each row execute function private.validate_push_device_update();
create trigger push_devices_write_audit
after insert or update on public.push_devices
for each row execute function private.write_notification_operations_audit_log();

create trigger notification_push_deliveries_set_updated_at
before update on public.notification_push_deliveries
for each row execute function private.set_updated_at();

create trigger shift_attendance_alerts_set_updated_at
before update on public.shift_attendance_alerts
for each row execute function private.set_updated_at();
create trigger shift_attendance_alerts_validate_update
before update on public.shift_attendance_alerts
for each row execute function private.validate_shift_attendance_alert_update();
create trigger shift_attendance_alerts_reject_delete
before delete on public.shift_attendance_alerts
for each row execute function private.reject_row_change();
create trigger shift_attendance_alerts_write_audit
after insert or update on public.shift_attendance_alerts
for each row execute function private.write_notification_operations_audit_log();

alter table public.push_devices enable row level security;
alter table public.notification_push_deliveries enable row level security;
alter table public.shift_attendance_alerts enable row level security;

create policy push_devices_select_own on public.push_devices
for select to authenticated using (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.organization_memberships membership
    where membership.organization_id = push_devices.organization_id
      and membership.user_id = (select auth.uid())
      and membership.status = 'ACTIVE'
  )
);

create policy push_devices_insert_own on public.push_devices
for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.organization_memberships membership
    where membership.organization_id = push_devices.organization_id
      and membership.user_id = (select auth.uid())
      and membership.status = 'ACTIVE'
  )
);

create policy push_devices_update_own on public.push_devices
for update to authenticated using (
  user_id = (select auth.uid())
) with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.organization_memberships membership
    where membership.organization_id = push_devices.organization_id
      and membership.user_id = (select auth.uid())
      and membership.status = 'ACTIVE'
  )
);

create policy push_devices_delete_own on public.push_devices
for delete to authenticated using (user_id = (select auth.uid()));

create policy shift_attendance_alerts_select_authorized
on public.shift_attendance_alerts
for select to authenticated using (
  (select private.is_organization_owner(organization_id))
  or (select private.has_manager_branch_scope(organization_id, branch_id))
);

revoke all on table public.push_devices from anon, authenticated;
revoke all on table public.notification_push_deliveries from anon, authenticated;
revoke all on table public.shift_attendance_alerts from anon, authenticated;

grant select (
  id, organization_id, user_id, platform, device_label, last_seen_at,
  revoked_at, created_at, updated_at
) on table public.push_devices to authenticated;
grant insert (
  organization_id, user_id, platform, expo_push_token, device_label
) on table public.push_devices to authenticated;
grant update (
  platform, expo_push_token, device_label, last_seen_at, revoked_at
) on table public.push_devices to authenticated;
grant delete on table public.push_devices to authenticated;
grant select on table public.shift_attendance_alerts to authenticated;

create or replace function public.run_shift_monitor(
  p_now timestamptz default statement_timestamp()
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  target_local_date date := (p_now at time zone 'Europe/Istanbul')::date;
  resolved_count integer := 0;
  reminder_count integer := 0;
  no_show_count integer := 0;
  new_alert_ids uuid[] := array[]::uuid[];
begin
  with resolved as (
    update public.shift_attendance_alerts alert
    set status = case
          when exists (
            select 1 from public.attendance_sessions session
            where session.shift_assignment_id = alert.shift_assignment_id
          ) then 'ARRIVED_LATE'::public.shift_attendance_alert_status
          else 'RESOLVED'::public.shift_attendance_alert_status
        end,
        resolved_at = p_now,
        resolution_reason = case
          when exists (
            select 1 from public.attendance_sessions session
            where session.shift_assignment_id = alert.shift_assignment_id
          ) then 'EMPLOYEE_CHECKED_IN'
          else 'SHIFT_CANCELLED_OR_EXCUSED'
        end
    from public.shift_assignments shift
    where alert.shift_assignment_id = shift.id
      and alert.status = 'NO_SHOW_PENDING'
      and (
        exists (
          select 1 from public.attendance_sessions session
          where session.shift_assignment_id = alert.shift_assignment_id
        )
        or shift.status = 'CANCELLED'
        or shift.absence_excused_at is not null
        or exists (
          select 1 from public.leave_requests leave_request
          where leave_request.organization_id = alert.organization_id
            and leave_request.employee_id = alert.employee_id
            and leave_request.status = 'APPROVED'
            and shift.planned_local_date between leave_request.start_date and leave_request.end_date
        )
      )
    returning alert.id
  )
  select count(*)::integer into resolved_count from resolved;

  with inserted as (
    insert into public.notifications (
      organization_id, recipient_user_id, notification_type, title, body,
      payload, deduplication_key
    )
    select
      shift.organization_id,
      membership.user_id,
      'SHIFT_REMINDER'::public.notification_type,
      'Vardiya hatırlatması',
      'Vardiyanız 60 dakika sonra başlayacak.',
      jsonb_build_object(
        'target', 'shift',
        'shiftAssignmentId', shift.id,
        'branchId', shift.branch_id
      ),
      'shift-reminder:' || shift.id::text
    from public.shift_assignments shift
    join public.employees employee
      on employee.id = shift.employee_id
      and employee.organization_id = shift.organization_id
      and employee.status = 'ACTIVE'
    join public.organization_memberships membership
      on membership.id = employee.membership_id
      and membership.organization_id = shift.organization_id
      and membership.status = 'ACTIVE'
    where shift.status = 'SCHEDULED'
      and shift.planned_start_at > p_now + interval '59 minutes'
      and shift.planned_start_at <= p_now + interval '60 minutes'
    on conflict (organization_id, recipient_user_id, deduplication_key) do nothing
    returning id
  )
  select count(*)::integer into reminder_count from inserted;

  with inserted as (
    insert into public.shift_attendance_alerts (
      organization_id, shift_assignment_id, employee_id, branch_id, status,
      detected_at
    )
    select
      shift.organization_id,
      shift.id,
      shift.employee_id,
      shift.branch_id,
      'NO_SHOW_PENDING',
      p_now
    from public.shift_assignments shift
    join public.employees employee
      on employee.id = shift.employee_id
      and employee.organization_id = shift.organization_id
      and employee.status = 'ACTIVE'
    where shift.status = 'SCHEDULED'
      and shift.absence_excused_at is null
      and p_now > shift.planned_start_at
        + make_interval(mins => coalesce((shift.plan_snapshot ->> 'lateToleranceMinutes')::integer, 0))
      and not exists (
        select 1 from public.attendance_sessions session
        where session.shift_assignment_id = shift.id
      )
      and not exists (
        select 1 from public.leave_requests leave_request
        where leave_request.organization_id = shift.organization_id
          and leave_request.employee_id = shift.employee_id
          and leave_request.status = 'APPROVED'
          and shift.planned_local_date between leave_request.start_date and leave_request.end_date
      )
    on conflict (shift_assignment_id) do nothing
    returning id
  )
  select
    coalesce(array_agg(id), array[]::uuid[]),
    count(*)::integer
  into new_alert_ids, no_show_count
  from inserted;

  insert into public.notifications (
    organization_id, recipient_user_id, notification_type, title, body,
    payload, deduplication_key
  )
  select
    alert.organization_id,
    membership.user_id,
    'NO_SHOW'::public.notification_type,
    'Giriş beklenen çalışan',
    'Planlanan vardiya başlangıcı geçti ancak giriş kaydı oluşmadı.',
    jsonb_build_object(
      'target', 'no-show',
      'alertId', alert.id,
      'shiftAssignmentId', alert.shift_assignment_id,
      'branchId', alert.branch_id
    ),
    'no-show:' || alert.shift_assignment_id::text
  from public.shift_attendance_alerts alert
  join public.organization_memberships membership
    on membership.organization_id = alert.organization_id
    and membership.status = 'ACTIVE'
  where alert.id = any(new_alert_ids)
    and (
      membership.role = 'OWNER'
      or (
        membership.role = 'MANAGER'
        and exists (
          select 1 from public.manager_branch_assignments assignment
          where assignment.organization_id = alert.organization_id
            and assignment.manager_membership_id = membership.id
            and assignment.branch_id = alert.branch_id
            and assignment.start_date <= target_local_date
            and (assignment.end_date is null or assignment.end_date >= target_local_date)
        )
      )
    )
  on conflict (organization_id, recipient_user_id, deduplication_key) do nothing;

  return jsonb_build_object(
    'remindersCreated', reminder_count,
    'noShowsCreated', no_show_count,
    'alertsResolved', resolved_count
  );
end;
$$;

revoke all on function public.run_shift_monitor(timestamptz) from public, anon, authenticated;
grant execute on function public.run_shift_monitor(timestamptz) to service_role;

create or replace function private.resolve_shift_alert_on_attendance()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.shift_assignment_id is not null then
    update public.shift_attendance_alerts
    set status = 'ARRIVED_LATE',
        resolved_at = new.check_in_at,
        resolution_reason = 'EMPLOYEE_CHECKED_IN'
    where shift_assignment_id = new.shift_assignment_id
      and status = 'NO_SHOW_PENDING';
  end if;
  return new;
end;
$$;

create or replace function private.resolve_shift_alert_on_shift_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'CANCELLED' or new.absence_excused_at is not null then
    update public.shift_attendance_alerts
    set status = 'RESOLVED',
        resolved_at = statement_timestamp(),
        resolution_reason = case
          when new.status = 'CANCELLED' then 'SHIFT_CANCELLED'
          else 'ABSENCE_EXCUSED'
        end
    where shift_assignment_id = new.id
      and status = 'NO_SHOW_PENDING';
  end if;
  return new;
end;
$$;

create or replace function private.resolve_shift_alert_on_leave_approval()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'APPROVED' and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    update public.shift_attendance_alerts alert
    set status = 'RESOLVED',
        resolved_at = statement_timestamp(),
        resolution_reason = 'APPROVED_LEAVE'
    from public.shift_assignments shift
    where alert.shift_assignment_id = shift.id
      and alert.organization_id = new.organization_id
      and alert.employee_id = new.employee_id
      and alert.status = 'NO_SHOW_PENDING'
      and shift.planned_local_date between new.start_date and new.end_date;
  end if;
  return new;
end;
$$;

revoke all on function private.resolve_shift_alert_on_attendance() from public;
revoke all on function private.resolve_shift_alert_on_shift_change() from public;
revoke all on function private.resolve_shift_alert_on_leave_approval() from public;

create trigger attendance_sessions_resolve_shift_alert
after insert on public.attendance_sessions
for each row execute function private.resolve_shift_alert_on_attendance();

create trigger shift_assignments_resolve_shift_alert
after update of status, absence_excused_at on public.shift_assignments
for each row execute function private.resolve_shift_alert_on_shift_change();

create trigger leave_requests_resolve_shift_alert
after insert or update of status on public.leave_requests
for each row execute function private.resolve_shift_alert_on_leave_approval();

create or replace function public.register_push_device(
  p_expo_push_token text,
  p_platform text,
  p_device_label text
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  target_user_id uuid := (select auth.uid());
  target_organization_id uuid;
  target_device public.push_devices%rowtype;
begin
  if p_platform not in ('IOS', 'ANDROID')
    or p_expo_push_token !~ '^(Exponent|Expo)PushToken\[[A-Za-z0-9_-]+\]$'
    or char_length(p_expo_push_token) > 255
    or (p_device_label is not null and char_length(btrim(p_device_label)) not between 1 and 120) then
    raise exception using errcode = '22023', message = 'invalid push device';
  end if;

  select membership.organization_id into target_organization_id
  from public.organization_memberships membership
  where membership.user_id = target_user_id
    and membership.status = 'ACTIVE';
  if target_organization_id is null then
    raise exception using errcode = '42501', message = 'active membership required';
  end if;

  select * into target_device
  from public.push_devices device
  where device.expo_push_token = p_expo_push_token
  for update;

  if found then
    if target_device.user_id <> target_user_id
      or target_device.organization_id <> target_organization_id then
      if target_device.revoked_at is null then
        raise exception using errcode = '42501', message = 'push token belongs to another user';
      end if;
      update public.push_devices
      set expo_push_token = 'revoked:' || target_device.id::text
      where id = target_device.id;
      insert into public.push_devices (
        organization_id, user_id, platform, expo_push_token, device_label
      ) values (
        target_organization_id, target_user_id,
        p_platform::public.push_device_platform, p_expo_push_token,
        nullif(btrim(p_device_label), '')
      ) returning id into target_device.id;
      return target_device.id;
    end if;
    update public.push_devices
    set platform = p_platform::public.push_device_platform,
        device_label = nullif(btrim(p_device_label), ''),
        last_seen_at = statement_timestamp(),
        revoked_at = null
    where id = target_device.id;
    return target_device.id;
  end if;

  insert into public.push_devices (
    organization_id, user_id, platform, expo_push_token, device_label
  ) values (
    target_organization_id, target_user_id,
    p_platform::public.push_device_platform, p_expo_push_token,
    nullif(btrim(p_device_label), '')
  ) returning id into target_device.id;
  return target_device.id;
end;
$$;

create or replace function public.revoke_push_device(p_device_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.push_devices
  set revoked_at = coalesce(revoked_at, statement_timestamp())
  where id = p_device_id
    and user_id = (select auth.uid());
  if not found then
    raise exception using errcode = 'P0002', message = 'push device not found';
  end if;
  update public.notification_push_deliveries
  set status = 'FAILED',
      last_error = 'DEVICE_REVOKED',
      claim_token = null,
      claim_expires_at = null
  where push_device_id = p_device_id
    and status in ('PENDING', 'RETRY', 'PROCESSING');
end;
$$;

create or replace function public.claim_push_deliveries(p_limit integer default 50)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  result jsonb;
begin
  if p_limit not between 1 and 100 then
    raise exception using errcode = '22023', message = 'invalid delivery claim limit';
  end if;

  insert into public.notification_push_deliveries (
    organization_id, notification_id, push_device_id
  )
  select notification.organization_id, notification.id, device.id
  from public.notifications notification
  join public.push_devices device
    on device.organization_id = notification.organization_id
    and device.user_id = notification.recipient_user_id
    and device.revoked_at is null
  join public.organization_memberships membership
    on membership.organization_id = notification.organization_id
    and membership.user_id = notification.recipient_user_id
    and membership.status = 'ACTIVE'
  where notification.created_at >= device.created_at
    and notification.read_at is null
  on conflict (notification_id, push_device_id) do nothing;

  update public.notification_push_deliveries delivery
  set status = 'FAILED',
      last_error = case
        when device.revoked_at is not null then 'DEVICE_REVOKED'
        when notification.read_at is not null then 'NOTIFICATION_READ'
        when notification.notification_type = 'SHIFT_REMINDER' then 'REMINDER_EXPIRED'
        else 'MEMBERSHIP_INACTIVE'
      end,
      claim_token = null,
      claim_expires_at = null
  from public.push_devices device, public.notifications notification
  where delivery.push_device_id = device.id
    and delivery.notification_id = notification.id
    and delivery.status in ('PENDING', 'RETRY', 'PROCESSING')
    and (
      device.revoked_at is not null
      or notification.read_at is not null
      or not exists (
        select 1 from public.organization_memberships membership
        where membership.organization_id = delivery.organization_id
          and membership.user_id = device.user_id
          and membership.status = 'ACTIVE'
      )
      or (
        notification.notification_type = 'SHIFT_REMINDER'
        and not exists (
          select 1 from public.shift_assignments shift
          where shift.id::text = notification.payload ->> 'shiftAssignmentId'
            and shift.organization_id = notification.organization_id
            and shift.status = 'SCHEDULED'
            and shift.planned_start_at > statement_timestamp()
        )
      )
    );

  with claimable as (
    select delivery.id
    from public.notification_push_deliveries delivery
    where (
        delivery.status in ('PENDING', 'RETRY')
        and delivery.next_attempt_at <= statement_timestamp()
      ) or (
        delivery.status = 'PROCESSING'
        and delivery.claim_expires_at <= statement_timestamp()
      )
    order by coalesce(delivery.claim_expires_at, delivery.next_attempt_at), delivery.created_at
    for update skip locked
    limit p_limit
  ), claimed as (
    update public.notification_push_deliveries delivery
    set status = 'PROCESSING',
        attempt_count = delivery.attempt_count + 1,
        claim_token = gen_random_uuid(),
        claim_expires_at = statement_timestamp() + interval '2 minutes'
    from claimable
    where delivery.id = claimable.id
    returning delivery.id, delivery.notification_id, delivery.push_device_id,
      delivery.claim_token
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'deliveryId', claimed.id,
        'claimToken', claimed.claim_token,
        'expoPushToken', device.expo_push_token,
        'title', notification.title,
        'body', notification.body,
        'payload', notification.payload
      ) order by claimed.id
    ),
    '[]'::jsonb
  ) into result
  from claimed
  join public.notifications notification on notification.id = claimed.notification_id
  join public.push_devices device on device.id = claimed.push_device_id;

  return result;
end;
$$;

create or replace function public.record_push_delivery_result(
  p_delivery_id uuid,
  p_claim_token uuid,
  p_status text,
  p_provider_ticket text,
  p_error_code text,
  p_invalid_token boolean
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target_delivery public.notification_push_deliveries%rowtype;
begin
  if p_status not in ('DELIVERED', 'RETRY', 'FAILED') then
    raise exception using errcode = '22023', message = 'invalid delivery result';
  end if;

  select * into target_delivery
  from public.notification_push_deliveries
  where id = p_delivery_id
  for update;
  if target_delivery.id is null
    or target_delivery.status <> 'PROCESSING'
    or target_delivery.claim_token is distinct from p_claim_token then
    raise exception using errcode = '23514', message = 'delivery is not processing';
  end if;

  update public.notification_push_deliveries
  set status = case
        when p_status = 'RETRY' and target_delivery.attempt_count >= 10
          then 'FAILED'::public.push_delivery_status
        else p_status::public.push_delivery_status
      end,
      provider_ticket = left(p_provider_ticket, 500),
      last_error = left(
        case
          when p_status = 'RETRY' and target_delivery.attempt_count >= 10
            then coalesce(p_error_code || ':', '') || 'MAX_RETRIES'
          else p_error_code
        end,
        1000
      ),
      next_attempt_at = case
        when p_status = 'RETRY' and target_delivery.attempt_count < 10
          then statement_timestamp() + make_interval(
            secs => least(
              3600::numeric,
              30::numeric * power(2::numeric, least(greatest(target_delivery.attempt_count - 1, 0), 7))
            )::integer
          )
        else next_attempt_at
      end,
      claim_token = null,
      claim_expires_at = null
  where id = p_delivery_id;

  if p_invalid_token then
    update public.push_devices
    set revoked_at = coalesce(revoked_at, statement_timestamp())
    where id = target_delivery.push_device_id;
    update public.notification_push_deliveries
    set status = 'FAILED',
        last_error = 'DEVICE_REVOKED',
        claim_token = null,
        claim_expires_at = null
    where push_device_id = target_delivery.push_device_id
      and id <> p_delivery_id
      and status in ('PENDING', 'RETRY', 'PROCESSING');
  end if;
end;
$$;

revoke all on function public.register_push_device(text, text, text) from public, anon;
revoke all on function public.revoke_push_device(uuid) from public, anon;
revoke all on function public.claim_push_deliveries(integer) from public, anon, authenticated;
revoke all on function public.record_push_delivery_result(uuid, uuid, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.register_push_device(text, text, text) to authenticated;
grant execute on function public.revoke_push_device(uuid) to authenticated;
grant execute on function public.claim_push_deliveries(integer) to service_role;
grant execute on function public.record_push_delivery_result(uuid, uuid, text, text, text, boolean) to service_role;
