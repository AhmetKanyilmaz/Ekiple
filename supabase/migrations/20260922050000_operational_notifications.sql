create or replace function private.notify_shift_assignment_created()
returns trigger language plpgsql security definer set search_path = '' as $$
declare target_user_id uuid;
begin
  select membership.user_id into target_user_id
  from public.employees employee
  join public.organization_memberships membership on membership.id = employee.membership_id
  where employee.id = new.employee_id;
  if target_user_id is not null then
    insert into public.notifications (
      organization_id, recipient_user_id, notification_type, title, body,
      payload, deduplication_key
    ) values (
      new.organization_id, target_user_id, 'SHIFT_ASSIGNED',
      'Yeni vardiya atandı', 'Yeni vardiyanız planlandı. Ayrıntıları vardiya listenizden görebilirsiniz.',
      jsonb_build_object('shiftAssignmentId', new.id), 'shift-assigned:' || new.id::text
    ) on conflict do nothing;
  end if;
  return new;
end;
$$;

create trigger shift_assignments_notify_employee
after insert on public.shift_assignments
for each row execute function private.notify_shift_assignment_created();

create or replace function public.detect_potential_missing_checkouts()
returns integer language plpgsql security definer set search_path = '' as $$
declare affected integer;
begin
  with flagged as (
    update public.attendance_sessions session
    set potential_missing_checkout = true
    where session.state in ('WORKING', 'ON_BREAK')
      and not session.potential_missing_checkout
      and statement_timestamp() > case
        when session.planned_end_at is not null then session.planned_end_at + interval '2 hours'
        else session.check_in_at + interval '16 hours'
      end
    returning session.id, session.organization_id, session.employee_id
  ), recipients as (
    select flagged.*, membership.user_id
    from flagged
    join public.employees employee on employee.id = flagged.employee_id
    join public.organization_memberships membership on membership.id = employee.membership_id
  ), notified as (
    insert into public.notifications (
      organization_id, recipient_user_id, notification_type, title, body,
      payload, deduplication_key
    )
    select organization_id, user_id, 'MISSING_CHECKOUT', 'Çıkış kaydı eksik görünüyor',
      'Açık kalan çalışma kaydınızı inceleyin ve gerekiyorsa düzeltme talebi gönderin.',
      jsonb_build_object('attendanceSessionId', id), 'missing-checkout:' || id::text
    from recipients
    on conflict do nothing
    returning 1
  )
  select count(*) into affected from flagged;
  return affected;
end;
$$;

revoke all on function private.notify_shift_assignment_created() from public;
