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
  )
);

create index notification_push_deliveries_queue_idx
on public.notification_push_deliveries (status, next_attempt_at)
where status in ('PENDING', 'RETRY');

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
