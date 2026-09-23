create type public.leave_type as enum (
  'ANNUAL',
  'SICK',
  'UNPAID',
  'EXCUSE',
  'OTHER'
);

create type public.leave_portion as enum (
  'FULL_DAY',
  'FIRST_HALF',
  'SECOND_HALF'
);

create type public.leave_request_status as enum (
  'PENDING',
  'APPROVED',
  'REJECTED',
  'CANCELLED'
);

create type public.leave_balance_transaction_type as enum (
  'MANUAL_ADJUSTMENT',
  'LEAVE_APPROVED',
  'LEAVE_RESTORED'
);

create table public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  employee_id uuid not null,
  branch_id uuid not null,
  leave_type public.leave_type not null,
  start_date date not null,
  end_date date not null,
  portion public.leave_portion not null default 'FULL_DAY',
  duration_days numeric(6, 2) generated always as (
    case
      when portion = 'FULL_DAY' then (end_date - start_date + 1)::numeric
      else 0.5::numeric
    end
  ) stored,
  reason text not null,
  status public.leave_request_status not null default 'PENDING',
  submitted_by uuid not null references auth.users (id) on delete restrict,
  reviewed_by uuid references auth.users (id) on delete restrict,
  reviewed_at timestamptz,
  review_comment text,
  self_review_reason text,
  cancelled_by uuid references auth.users (id) on delete restrict,
  cancelled_at timestamptz,
  cancellation_reason text,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  constraint leave_requests_id_organization_unique unique (id, organization_id),
  constraint leave_requests_employee_tenant_fkey foreign key (employee_id, organization_id)
    references public.employees (id, organization_id) on delete restrict,
  constraint leave_requests_branch_tenant_fkey foreign key (branch_id, organization_id)
    references public.branches (id, organization_id) on delete restrict,
  constraint leave_requests_date_order check (end_date >= start_date),
  constraint leave_requests_half_day_range check (
    portion = 'FULL_DAY' or start_date = end_date
  ),
  constraint leave_requests_reason_length check (
    char_length(btrim(reason)) between 3 and 1000
  ),
  constraint leave_requests_review_comment_length check (
    review_comment is null or char_length(btrim(review_comment)) between 2 and 1000
  ),
  constraint leave_requests_self_review_reason_length check (
    self_review_reason is null or char_length(btrim(self_review_reason)) between 3 and 1000
  ),
  constraint leave_requests_cancellation_reason_length check (
    cancellation_reason is null or char_length(btrim(cancellation_reason)) between 3 and 1000
  ),
  constraint leave_requests_state check (
    (status = 'PENDING' and reviewed_by is null and reviewed_at is null and cancelled_by is null and cancelled_at is null)
    or (status in ('APPROVED', 'REJECTED') and reviewed_by is not null and reviewed_at is not null and cancelled_by is null and cancelled_at is null)
    or (status = 'CANCELLED' and cancelled_by is not null and cancelled_at is not null and cancellation_reason is not null)
  )
);

alter table public.leave_requests
add constraint leave_requests_no_active_overlap
exclude using gist (
  employee_id with =,
  daterange(start_date, end_date, '[]') with &&
) where (status in ('PENDING', 'APPROVED'));

create index leave_requests_review_queue_idx
on public.leave_requests (organization_id, status, created_at desc);

create index leave_requests_employee_dates_idx
on public.leave_requests (employee_id, start_date, end_date)
where status = 'APPROVED';

create table public.leave_balance_transactions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  employee_id uuid not null,
  leave_type public.leave_type not null,
  amount_days numeric(6, 2) not null,
  transaction_type public.leave_balance_transaction_type not null,
  leave_request_id uuid,
  reason text not null,
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default statement_timestamp(),
  constraint leave_balance_transactions_employee_tenant_fkey foreign key (employee_id, organization_id)
    references public.employees (id, organization_id) on delete restrict,
  constraint leave_balance_transactions_request_tenant_fkey foreign key (leave_request_id, organization_id)
    references public.leave_requests (id, organization_id) on delete restrict,
  constraint leave_balance_transactions_amount check (
    amount_days <> 0 and mod(abs(amount_days), 0.5) = 0
  ),
  constraint leave_balance_transactions_reason_length check (
    char_length(btrim(reason)) between 3 and 500
  ),
  constraint leave_balance_transactions_source check (
    (transaction_type = 'MANUAL_ADJUSTMENT' and leave_request_id is null)
    or (transaction_type in ('LEAVE_APPROVED', 'LEAVE_RESTORED') and leave_request_id is not null)
  )
);

create unique index leave_balance_transactions_request_type_unique
on public.leave_balance_transactions (leave_request_id, transaction_type)
where leave_request_id is not null;

create index leave_balance_transactions_employee_idx
on public.leave_balance_transactions (employee_id, leave_type, created_at);

create table public.leave_request_documents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  leave_request_id uuid not null,
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null,
  size_bytes integer not null,
  uploaded_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default statement_timestamp(),
  constraint leave_request_documents_request_tenant_fkey foreign key (leave_request_id, organization_id)
    references public.leave_requests (id, organization_id) on delete restrict,
  constraint leave_request_documents_path_length check (
    char_length(storage_path) between 10 and 500
  ),
  constraint leave_request_documents_file_name_length check (
    char_length(btrim(file_name)) between 1 and 255
  ),
  constraint leave_request_documents_mime check (
    mime_type in ('application/pdf', 'image/jpeg', 'image/png')
  ),
  constraint leave_request_documents_size check (
    size_bytes between 1 and 5242880
  )
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'leave-documents',
  'leave-documents',
  false,
  5242880,
  array['application/pdf', 'image/jpeg', 'image/png']::text[]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create trigger leave_requests_set_updated_at before update on public.leave_requests
for each row execute function private.set_updated_at();

create trigger leave_requests_reject_delete before delete on public.leave_requests
for each row execute function private.reject_row_change();

create trigger leave_balance_transactions_reject_change before update or delete on public.leave_balance_transactions
for each row execute function private.reject_row_change();

create trigger leave_request_documents_reject_change before update or delete on public.leave_request_documents
for each row execute function private.reject_row_change();

alter table public.leave_requests enable row level security;
alter table public.leave_balance_transactions enable row level security;
alter table public.leave_request_documents enable row level security;

create policy leave_requests_select_authorized on public.leave_requests
for select to authenticated using (
  (select private.is_employee_self(employee_id))
  or (select private.is_organization_owner(organization_id))
  or (select private.has_manager_branch_scope(organization_id, branch_id))
);

create policy leave_balance_transactions_select_authorized on public.leave_balance_transactions
for select to authenticated using (
  (select private.is_employee_self(employee_id))
  or (select private.is_organization_owner(organization_id))
  or (select private.manager_can_read_employee(organization_id, employee_id))
);

create policy leave_request_documents_select_authorized on public.leave_request_documents
for select to authenticated using (
  exists (
    select 1
    from public.leave_requests request
    where request.id = leave_request_id
      and (
        private.is_employee_self(request.employee_id)
        or private.is_organization_owner(request.organization_id)
        or private.has_manager_branch_scope(request.organization_id, request.branch_id)
      )
  )
);

revoke all on table public.leave_requests from anon, authenticated;
revoke all on table public.leave_balance_transactions from anon, authenticated;
revoke all on table public.leave_request_documents from anon, authenticated;
grant select on table public.leave_requests to authenticated;
grant select on table public.leave_balance_transactions to authenticated;
grant select on table public.leave_request_documents to authenticated;

create or replace function private.notify_leave_reviewers(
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
  select distinct
    target_organization_id,
    membership.user_id,
    'LEAVE_SUBMITTED'::public.notification_type,
    'Yeni izin talebi',
    'Bir çalışan incelemeniz için yeni bir izin talebi gönderdi.',
    jsonb_build_object('leaveRequestId', target_request_id),
    'leave-submitted:' || target_request_id::text
  from public.organization_memberships membership
  where membership.organization_id = target_organization_id
    and membership.status = 'ACTIVE'
    and (
      membership.role = 'OWNER'
      or (
        membership.role = 'MANAGER'
        and exists (
          select 1
          from public.manager_branch_assignments assignment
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

create or replace function private.notify_leave_employee(
  target_request public.leave_requests,
  target_type public.notification_type,
  target_title text,
  target_body text
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target_user_id uuid;
begin
  select membership.user_id into target_user_id
  from public.employees employee
  join public.organization_memberships membership on membership.id = employee.membership_id
  where employee.id = target_request.employee_id;

  if target_user_id is not null then
    insert into public.notifications (
      organization_id, recipient_user_id, notification_type, title, body,
      payload, deduplication_key
    ) values (
      target_request.organization_id,
      target_user_id,
      target_type,
      target_title,
      target_body,
      jsonb_build_object('leaveRequestId', target_request.id),
      'leave-status:' || target_request.id::text || ':' || target_type::text
    ) on conflict do nothing;
  end if;
end;
$$;

create or replace function public.submit_leave_request(
  p_leave_type public.leave_type,
  p_start_date date,
  p_end_date date,
  p_portion public.leave_portion,
  p_reason text
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  target_organization_id uuid;
  target_employee_id uuid;
  target_branch_id uuid;
  target_request_id uuid;
  local_today date;
begin
  select employee.organization_id, employee.id
  into target_organization_id, target_employee_id
  from public.employees employee
  join public.organization_memberships membership
    on membership.id = employee.membership_id
    and membership.organization_id = employee.organization_id
  join public.organizations organization on organization.id = employee.organization_id
  where membership.user_id = (select auth.uid())
    and membership.status = 'ACTIVE'
    and employee.status = 'ACTIVE'
    and organization.is_active;

  if target_employee_id is null then
    raise exception using errcode = '42501', message = 'active employee account required';
  end if;

  local_today := private.organization_local_date(target_organization_id);
  if p_end_date < p_start_date
    or p_start_date < local_today - 30
    or p_end_date > local_today + 365
    or (p_portion <> 'FULL_DAY' and p_start_date <> p_end_date) then
    raise exception using errcode = '22023', message = 'invalid leave date range';
  end if;

  select assignment.branch_id into target_branch_id
  from public.employee_branch_assignments assignment
  where assignment.organization_id = target_organization_id
    and assignment.employee_id = target_employee_id
    and assignment.assignment_type = 'PRIMARY'
    and assignment.start_date <= p_start_date
    and (assignment.end_date is null or assignment.end_date >= p_start_date)
  order by assignment.start_date desc
  limit 1;

  if target_branch_id is null then
    raise exception using errcode = '23514', message = 'primary branch assignment required for leave start date';
  end if;

  insert into public.leave_requests (
    organization_id, employee_id, branch_id, leave_type, start_date, end_date,
    portion, reason, submitted_by
  ) values (
    target_organization_id, target_employee_id, target_branch_id, p_leave_type,
    p_start_date, p_end_date, p_portion, btrim(p_reason), (select auth.uid())
  ) returning id into target_request_id;

  perform private.notify_leave_reviewers(
    target_organization_id, target_branch_id, target_request_id
  );
  return target_request_id;
end;
$$;

create or replace function public.review_leave_request(
  p_request_id uuid,
  p_decision public.leave_request_status,
  p_review_comment text,
  p_self_review_reason text
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target_request public.leave_requests%rowtype;
  reviewer_employee_id uuid;
begin
  if p_decision not in ('APPROVED', 'REJECTED') then
    raise exception using errcode = '22023', message = 'decision must be APPROVED or REJECTED';
  end if;

  select * into target_request
  from public.leave_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'leave request not found';
  end if;
  if target_request.status <> 'PENDING' then
    raise exception using errcode = '23514', message = 'leave request already reviewed';
  end if;
  if not private.is_organization_owner(target_request.organization_id)
    and not private.has_manager_branch_scope(target_request.organization_id, target_request.branch_id) then
    raise exception using errcode = '42501', message = 'not authorized to review leave';
  end if;

  select employee.id into reviewer_employee_id
  from public.employees employee
  join public.organization_memberships membership on membership.id = employee.membership_id
  where membership.user_id = (select auth.uid())
    and employee.organization_id = target_request.organization_id;

  if reviewer_employee_id = target_request.employee_id then
    if not private.is_organization_owner(target_request.organization_id) then
      raise exception using errcode = '42501', message = 'manager cannot review own leave';
    end if;
    if p_self_review_reason is null or char_length(btrim(p_self_review_reason)) < 3 then
      raise exception using errcode = '22023', message = 'owner self-review reason is required';
    end if;
  end if;

  update public.leave_requests set
    status = p_decision,
    reviewed_by = (select auth.uid()),
    reviewed_at = statement_timestamp(),
    review_comment = nullif(btrim(p_review_comment), ''),
    self_review_reason = nullif(btrim(p_self_review_reason), '')
  where id = target_request.id;

  if p_decision = 'APPROVED' and target_request.leave_type = 'ANNUAL' then
    insert into public.leave_balance_transactions (
      organization_id, employee_id, leave_type, amount_days, transaction_type,
      leave_request_id, reason, created_by
    ) values (
      target_request.organization_id, target_request.employee_id, 'ANNUAL',
      -target_request.duration_days, 'LEAVE_APPROVED', target_request.id,
      'Onaylanan yıllık izin', (select auth.uid())
    );
  end if;

  perform private.notify_leave_employee(
    target_request,
    case when p_decision = 'APPROVED'
      then 'LEAVE_APPROVED'::public.notification_type
      else 'LEAVE_REJECTED'::public.notification_type end,
    case when p_decision = 'APPROVED'
      then 'İzin talebiniz onaylandı'
      else 'İzin talebiniz reddedildi' end,
    coalesce(nullif(btrim(p_review_comment), ''), 'İzin talebiniz yönetici tarafından incelendi.')
  );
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
  if caller_is_employee and target_request.status <> 'PENDING' then
    raise exception using errcode = '42501', message = 'employee can cancel only pending leave';
  end if;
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

  perform private.notify_leave_employee(
    target_request,
    'LEAVE_CANCELLED'::public.notification_type,
    'İzin talebi iptal edildi',
    btrim(p_reason)
  );
end;
$$;

create or replace function public.adjust_leave_balance(
  p_employee_id uuid,
  p_leave_type public.leave_type,
  p_amount_days numeric,
  p_reason text
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  target_organization_id uuid;
  target_transaction_id uuid;
begin
  select employee.organization_id into target_organization_id
  from public.employees employee
  where employee.id = p_employee_id;

  if target_organization_id is null then
    raise exception using errcode = 'P0002', message = 'employee not found';
  end if;
  if not private.is_organization_owner(target_organization_id) then
    raise exception using errcode = '42501', message = 'only owner can adjust leave balance';
  end if;
  if p_amount_days = 0 or mod(abs(p_amount_days), 0.5) <> 0 then
    raise exception using errcode = '22023', message = 'balance amount must use half-day increments';
  end if;

  insert into public.leave_balance_transactions (
    organization_id, employee_id, leave_type, amount_days, transaction_type,
    reason, created_by
  ) values (
    target_organization_id, p_employee_id, p_leave_type, p_amount_days,
    'MANUAL_ADJUSTMENT', btrim(p_reason), (select auth.uid())
  ) returning id into target_transaction_id;

  return target_transaction_id;
end;
$$;

create or replace function public.register_leave_document(
  p_leave_request_id uuid,
  p_storage_path text,
  p_file_name text,
  p_mime_type text,
  p_size_bytes integer
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  target_request public.leave_requests%rowtype;
  target_document_id uuid;
begin
  select * into target_request
  from public.leave_requests
  where id = p_leave_request_id;

  if not found then
    raise exception using errcode = 'P0002', message = 'leave request not found';
  end if;
  if not private.is_employee_self(target_request.employee_id)
    and not private.is_organization_owner(target_request.organization_id)
    and not private.has_manager_branch_scope(target_request.organization_id, target_request.branch_id) then
    raise exception using errcode = '42501', message = 'not authorized to attach leave document';
  end if;
  if p_storage_path not like target_request.organization_id::text || '/' || target_request.id::text || '/%' then
    raise exception using errcode = '22023', message = 'invalid leave document path';
  end if;

  insert into public.leave_request_documents (
    organization_id, leave_request_id, storage_path, file_name, mime_type,
    size_bytes, uploaded_by
  ) values (
    target_request.organization_id, target_request.id, p_storage_path,
    btrim(p_file_name), p_mime_type, p_size_bytes, (select auth.uid())
  ) returning id into target_document_id;

  return target_document_id;
end;
$$;

create or replace function private.write_leave_audit_log()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  target_resource_id uuid;
  target_request_id text;
begin
  target_resource_id := coalesce(new.id, old.id);
  target_request_id := coalesce(
    nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-request-id',
    gen_random_uuid()::text
  );

  insert into public.audit_logs (
    organization_id, actor_user_id, actor_type, action, resource_type,
    resource_id, request_id, before_state, after_state
  ) values (
    coalesce(new.organization_id, old.organization_id),
    (select auth.uid()),
    case when (select auth.uid()) is null then 'SYSTEM' else 'USER' end,
    upper(tg_table_name || '_' || tg_op),
    tg_table_name,
    target_resource_id,
    target_request_id,
    case when tg_op = 'INSERT' then null else jsonb_build_object(
      'status', to_jsonb(old) -> 'status',
      'employeeId', to_jsonb(old) -> 'employee_id',
      'leaveType', to_jsonb(old) -> 'leave_type',
      'amountDays', to_jsonb(old) -> 'amount_days'
    ) end,
    case when tg_op = 'DELETE' then null else jsonb_build_object(
      'status', to_jsonb(new) -> 'status',
      'employeeId', to_jsonb(new) -> 'employee_id',
      'leaveType', to_jsonb(new) -> 'leave_type',
      'amountDays', to_jsonb(new) -> 'amount_days'
    ) end
  );
  return coalesce(new, old);
exception
  when invalid_text_representation then
    insert into public.audit_logs (
      organization_id, actor_user_id, actor_type, action, resource_type,
      resource_id, request_id, before_state, after_state
    ) values (
      coalesce(new.organization_id, old.organization_id), (select auth.uid()),
      case when (select auth.uid()) is null then 'SYSTEM' else 'USER' end,
      upper(tg_table_name || '_' || tg_op), tg_table_name, target_resource_id,
      gen_random_uuid()::text, null,
      case when tg_op = 'DELETE' then null else jsonb_build_object('recorded', true) end
    );
    return coalesce(new, old);
end;
$$;

create trigger leave_requests_write_audit_log
after insert or update on public.leave_requests
for each row execute function private.write_leave_audit_log();

create trigger leave_balance_transactions_write_audit_log
after insert on public.leave_balance_transactions
for each row execute function private.write_leave_audit_log();

create trigger leave_request_documents_write_audit_log
after insert on public.leave_request_documents
for each row execute function private.write_leave_audit_log();

revoke all on function private.notify_leave_reviewers(uuid, uuid, uuid) from public;
revoke all on function private.notify_leave_employee(public.leave_requests, public.notification_type, text, text) from public;
revoke all on function private.write_leave_audit_log() from public;
revoke all on function public.submit_leave_request(public.leave_type, date, date, public.leave_portion, text) from public;
revoke all on function public.review_leave_request(uuid, public.leave_request_status, text, text) from public;
revoke all on function public.cancel_leave_request(uuid, text) from public;
revoke all on function public.adjust_leave_balance(uuid, public.leave_type, numeric, text) from public;
revoke all on function public.register_leave_document(uuid, text, text, text, integer) from public;

grant execute on function public.submit_leave_request(public.leave_type, date, date, public.leave_portion, text) to authenticated;
grant execute on function public.review_leave_request(uuid, public.leave_request_status, text, text) to authenticated;
grant execute on function public.cancel_leave_request(uuid, text) to authenticated;
grant execute on function public.adjust_leave_balance(uuid, public.leave_type, numeric, text) to authenticated;
grant execute on function public.register_leave_document(uuid, text, text, text, integer) to authenticated;
