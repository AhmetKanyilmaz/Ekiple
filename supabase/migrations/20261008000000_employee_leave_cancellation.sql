create or replace function private.notify_leave_cancellation_reviewers(
  target_request public.leave_requests
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (
    organization_id, recipient_user_id, notification_type, title, body,
    payload, deduplication_key
  )
  select distinct
    target_request.organization_id,
    membership.user_id,
    'LEAVE_CANCELLED'::public.notification_type,
    'İzin talebi çalışan tarafından iptal edildi',
    'Onaylı veya bekleyen bir izin talebi çalışan tarafından iptal edildi.',
    jsonb_build_object('leaveRequestId', target_request.id),
    'leave-cancelled-reviewer:' || target_request.id::text
  from public.organization_memberships membership
  where membership.organization_id = target_request.organization_id
    and membership.status = 'ACTIVE'
    and (
      membership.role = 'OWNER'
      or (
        membership.role = 'MANAGER'
        and exists (
          select 1
          from public.manager_branch_assignments assignment
          where assignment.manager_membership_id = membership.id
            and assignment.branch_id = target_request.branch_id
            and assignment.start_date <= private.organization_local_date(target_request.organization_id)
            and (
              assignment.end_date is null
              or assignment.end_date >= private.organization_local_date(target_request.organization_id)
            )
        )
      )
    )
  on conflict do nothing;
end;
$$;

create or replace function public.cancel_leave_request(
  p_request_id uuid,
  p_reason text
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target_request public.leave_requests%rowtype;
  caller_is_employee boolean;
begin
  select * into target_request
  from public.leave_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'leave request not found';
  end if;
  if target_request.status not in ('PENDING', 'APPROVED') then
    raise exception using errcode = '23514', message = 'leave request cannot be cancelled';
  end if;

  caller_is_employee := private.is_employee_self(target_request.employee_id);
  if not caller_is_employee
    and not private.is_organization_owner(target_request.organization_id)
    and not private.has_manager_branch_scope(target_request.organization_id, target_request.branch_id) then
    raise exception using errcode = '42501', message = 'not authorized to cancel leave';
  end if;

  update public.leave_requests set
    status = 'CANCELLED',
    cancelled_by = (select auth.uid()),
    cancelled_at = statement_timestamp(),
    cancellation_reason = btrim(p_reason)
  where id = target_request.id;

  if target_request.status = 'APPROVED' and target_request.leave_type = 'ANNUAL' then
    insert into public.leave_balance_transactions (
      organization_id, employee_id, leave_type, amount_days, transaction_type,
      leave_request_id, reason, created_by
    ) values (
      target_request.organization_id, target_request.employee_id, 'ANNUAL',
      target_request.duration_days, 'LEAVE_RESTORED', target_request.id,
      'İptal edilen yıllık izin iadesi', (select auth.uid())
    );
  end if;

  if caller_is_employee then
    perform private.notify_leave_cancellation_reviewers(target_request);
  else
    perform private.notify_leave_employee(
      target_request,
      'LEAVE_CANCELLED'::public.notification_type,
      'İzin talebi iptal edildi',
      btrim(p_reason)
    );
  end if;
end;
$$;

revoke all on function private.notify_leave_cancellation_reviewers(public.leave_requests) from public;
