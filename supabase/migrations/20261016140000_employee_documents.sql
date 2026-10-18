create type public.employee_document_status as enum ('CURRENT', 'SUPERSEDED');

create or replace function private.valid_document_reminder_days(target_days integer[])
returns boolean language sql immutable set search_path = '' as $$
  select cardinality(target_days) <= 20
    and cardinality(target_days) = (select count(distinct day) from unnest(target_days) day)
    and not exists (select 1 from unnest(target_days) day where day < 1 or day > 365);
$$;

create table public.document_types (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  name text not null,
  requires_expiry boolean not null default false,
  reminder_days integer[] not null default array[30, 7, 1],
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  constraint document_types_id_organization_unique unique (id, organization_id),
  constraint document_types_name_length check (char_length(btrim(name)) between 2 and 100),
  constraint document_types_name_unique unique (organization_id, name),
  constraint document_types_reminders_valid check (private.valid_document_reminder_days(reminder_days))
);

create table public.employee_documents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  employee_id uuid not null,
  document_type_id uuid not null,
  display_name text not null,
  storage_path text not null unique,
  mime_type text not null,
  size_bytes integer not null,
  issued_on date,
  expires_on date,
  version integer not null,
  status public.employee_document_status not null default 'CURRENT',
  uploaded_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default statement_timestamp(),
  superseded_at timestamptz,
  constraint employee_documents_id_organization_unique unique (id, organization_id),
  constraint employee_documents_employee_tenant_fkey foreign key (employee_id, organization_id)
    references public.employees (id, organization_id) on delete restrict,
  constraint employee_documents_type_tenant_fkey foreign key (document_type_id, organization_id)
    references public.document_types (id, organization_id) on delete restrict,
  constraint employee_documents_version_unique unique (employee_id, document_type_id, version),
  constraint employee_documents_display_name_length check (char_length(btrim(display_name)) between 1 and 160),
  constraint employee_documents_path_length check (char_length(storage_path) between 10 and 500),
  constraint employee_documents_mime check (mime_type in ('application/pdf', 'image/jpeg', 'image/png')),
  constraint employee_documents_size check (size_bytes between 1 and 5242880),
  constraint employee_documents_version_positive check (version > 0),
  constraint employee_documents_date_order check (expires_on is null or issued_on is null or expires_on >= issued_on),
  constraint employee_documents_status_time check (
    (status = 'CURRENT' and superseded_at is null)
    or (status = 'SUPERSEDED' and superseded_at is not null)
  )
);

create unique index employee_documents_one_current_idx
on public.employee_documents (employee_id, document_type_id)
where status = 'CURRENT';
create index employee_documents_employee_created_idx
on public.employee_documents (organization_id, employee_id, created_at desc);
create index employee_documents_expiry_idx
on public.employee_documents (organization_id, expires_on)
where status = 'CURRENT' and expires_on is not null;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('employee-documents', 'employee-documents', false, 5242880, array['application/pdf', 'image/jpeg', 'image/png']::text[])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function private.validate_employee_document()
returns trigger language plpgsql security definer set search_path = '' as $$
declare target_requires_expiry boolean;
begin
  select document_type.requires_expiry into target_requires_expiry
  from public.document_types document_type
  where document_type.id = new.document_type_id
    and document_type.organization_id = new.organization_id;
  if not found then
    raise exception using errcode = '23503', message = 'document type not found';
  end if;
  if target_requires_expiry and new.expires_on is null then
    raise exception using errcode = '23514', message = 'expiry is required';
  end if;
  if new.storage_path <> new.organization_id::text || '/' || new.employee_id::text || '/' || new.id::text || '/' || new.version::text then
    raise exception using errcode = '23514', message = 'invalid employee document storage path';
  end if;
  return new;
end;
$$;

create or replace function private.guard_employee_document_history()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception using errcode = 'P0001', message = 'employee document history cannot be deleted';
  end if;
  if (to_jsonb(new) - array['status', 'superseded_at']) is distinct from (to_jsonb(old) - array['status', 'superseded_at'])
    or old.status <> 'CURRENT' or new.status <> 'SUPERSEDED' or new.superseded_at is null then
    raise exception using errcode = 'P0001', message = 'employee document version is immutable';
  end if;
  return new;
end;
$$;

create or replace function private.guard_document_type_tenant()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.organization_id is distinct from new.organization_id then
    raise exception using errcode = 'P0001', message = 'document type tenant is immutable';
  end if;
  return new;
end;
$$;

create trigger document_types_set_updated_at before update on public.document_types
for each row execute function private.set_updated_at();
create trigger document_types_guard_tenant before update on public.document_types
for each row execute function private.guard_document_type_tenant();
create trigger employee_documents_validate before insert on public.employee_documents
for each row execute function private.validate_employee_document();
create trigger employee_documents_guard_history before update or delete on public.employee_documents
for each row execute function private.guard_employee_document_history();
create trigger employee_documents_write_audit after insert or update on public.employee_documents
for each row execute function private.write_tenant_audit_log();

alter table public.document_types enable row level security;
alter table public.employee_documents enable row level security;

create policy document_types_select_tenant on public.document_types
for select to authenticated using (
  exists (
    select 1 from public.organization_memberships membership
    join public.organizations organization on organization.id = membership.organization_id
    where membership.organization_id = document_types.organization_id
      and membership.user_id = (select auth.uid())
      and membership.status = 'ACTIVE'
      and organization.is_active
  )
);
create policy employee_documents_select_authorized on public.employee_documents
for select to authenticated using (
  (select private.is_employee_self(employee_id))
  or (select private.is_organization_owner(organization_id))
  or (select private.manager_can_read_employee(organization_id, employee_id))
);

revoke all on table public.document_types from anon, authenticated;
revoke all on table public.employee_documents from anon, authenticated;
grant select on table public.document_types to authenticated;
grant select on table public.employee_documents to authenticated;

create or replace function public.create_document_type(
  p_actor_user_id uuid,
  p_name text,
  p_requires_expiry boolean,
  p_reminder_days integer[]
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare caller_membership public.organization_memberships%rowtype; target_id uuid;
begin
  select membership.* into caller_membership
  from public.organization_memberships membership
  join public.organizations organization on organization.id = membership.organization_id
  where membership.user_id = p_actor_user_id and membership.status = 'ACTIVE' and organization.is_active;
  if not found or caller_membership.role <> 'OWNER' then
    raise exception using errcode = '42501', message = 'only owners can create document types';
  end if;
  insert into public.document_types (organization_id, name, requires_expiry, reminder_days, created_by)
  values (caller_membership.organization_id, btrim(p_name), p_requires_expiry, p_reminder_days, p_actor_user_id)
  returning id into target_id;
  return target_id;
end;
$$;

create or replace function public.create_employee_document(
  p_actor_user_id uuid,
  p_document_id uuid,
  p_employee_id uuid,
  p_document_type_id uuid,
  p_display_name text,
  p_storage_path text,
  p_mime_type text,
  p_size_bytes integer,
  p_issued_on date,
  p_expires_on date
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare caller_membership public.organization_memberships%rowtype;
begin
  select membership.* into caller_membership
  from public.organization_memberships membership
  join public.organizations organization on organization.id = membership.organization_id
  where membership.user_id = p_actor_user_id and membership.status = 'ACTIVE' and organization.is_active;
  if not found or caller_membership.role not in ('OWNER', 'MANAGER') then
    raise exception using errcode = '42501', message = 'not authorized to upload employee documents';
  end if;
  if caller_membership.role = 'MANAGER'
    and not private.manager_can_read_employee(caller_membership.organization_id, p_employee_id) then
    raise exception using errcode = '42501', message = 'manager branch scope does not cover employee';
  end if;
  if not public.check_api_rate_limit(
    extensions.digest(pg_catalog.convert_to('employee-document-write-rpc:' || p_actor_user_id::text, 'UTF8'), 'sha256'),
    10, 60
  ) then
    raise exception using errcode = 'P0003', message = 'employee document write rate limit exceeded';
  end if;
  insert into public.employee_documents (
    id, organization_id, employee_id, document_type_id, display_name, storage_path,
    mime_type, size_bytes, issued_on, expires_on, version, status, uploaded_by
  ) values (
    p_document_id, caller_membership.organization_id, p_employee_id, p_document_type_id,
    btrim(p_display_name), p_storage_path, p_mime_type, p_size_bytes, p_issued_on,
    p_expires_on, 1, 'CURRENT', p_actor_user_id
  );
  return p_document_id;
end;
$$;

create or replace function public.replace_employee_document(
  p_actor_user_id uuid,
  p_current_document_id uuid,
  p_new_document_id uuid,
  p_display_name text,
  p_storage_path text,
  p_mime_type text,
  p_size_bytes integer,
  p_issued_on date,
  p_expires_on date
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  caller_membership public.organization_memberships%rowtype;
  current_document public.employee_documents%rowtype;
  next_version integer;
begin
  select membership.* into caller_membership
  from public.organization_memberships membership
  join public.organizations organization on organization.id = membership.organization_id
  where membership.user_id = p_actor_user_id and membership.status = 'ACTIVE' and organization.is_active;
  if not found or caller_membership.role not in ('OWNER', 'MANAGER') then
    raise exception using errcode = '42501', message = 'not authorized to replace employee documents';
  end if;
  select document.* into current_document
  from public.employee_documents document
  where document.id = p_current_document_id
    and document.organization_id = caller_membership.organization_id
    and document.status = 'CURRENT'
  for update;
  if not found then raise exception using errcode = 'P0002', message = 'current document not found'; end if;
  if caller_membership.role = 'MANAGER'
    and not private.manager_can_read_employee(caller_membership.organization_id, current_document.employee_id) then
    raise exception using errcode = '42501', message = 'manager branch scope does not cover employee';
  end if;
  if not public.check_api_rate_limit(
    extensions.digest(pg_catalog.convert_to('employee-document-write-rpc:' || p_actor_user_id::text, 'UTF8'), 'sha256'),
    10, 60
  ) then
    raise exception using errcode = 'P0003', message = 'employee document write rate limit exceeded';
  end if;
  next_version := current_document.version + 1;
  update public.employee_documents
  set status = 'SUPERSEDED', superseded_at = statement_timestamp()
  where id = current_document.id;
  insert into public.employee_documents (
    id, organization_id, employee_id, document_type_id, display_name, storage_path,
    mime_type, size_bytes, issued_on, expires_on, version, status, uploaded_by
  ) values (
    p_new_document_id, current_document.organization_id, current_document.employee_id,
    current_document.document_type_id, btrim(p_display_name), p_storage_path, p_mime_type,
    p_size_bytes, p_issued_on, p_expires_on, next_version, 'CURRENT', p_actor_user_id
  );
  return p_new_document_id;
end;
$$;

revoke all on function public.create_document_type(uuid, text, boolean, integer[]) from public;
revoke all on function public.create_employee_document(uuid, uuid, uuid, uuid, text, text, text, integer, date, date) from public;
revoke all on function public.replace_employee_document(uuid, uuid, uuid, text, text, text, integer, date, date) from public;
grant execute on function public.create_document_type(uuid, text, boolean, integer[]) to service_role;
grant execute on function public.create_employee_document(uuid, uuid, uuid, uuid, text, text, text, integer, date, date) to service_role;
grant execute on function public.replace_employee_document(uuid, uuid, uuid, text, text, text, integer, date, date) to service_role;

create or replace function public.detect_expiring_documents(p_today date)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare notifications_created integer := 0; documents_matched integer := 0;
begin
  if p_today is null then
    raise exception using errcode = '22004', message = 'expiry detection date is required';
  end if;

  with eligible_documents as (
    select
      document.id as document_id,
      document.organization_id,
      document.employee_id,
      document.version,
      document.expires_on,
      document_type.name as document_type_name,
      case
        when document.expires_on < p_today then 'EXPIRED'
        else (document.expires_on - p_today)::text
      end as threshold
    from public.employee_documents document
    join public.document_types document_type
      on document_type.id = document.document_type_id
      and document_type.organization_id = document.organization_id
    join public.employees employee
      on employee.id = document.employee_id
      and employee.organization_id = document.organization_id
      and employee.status = 'ACTIVE'
    join public.organizations organization
      on organization.id = document.organization_id
      and organization.is_active
    where document.status = 'CURRENT'
      and document.expires_on is not null
      and (
        document.expires_on < p_today
        or document.expires_on - p_today = any(document_type.reminder_days)
      )
  ), recipients as (
    select distinct
      document.*,
      membership.user_id as recipient_user_id
    from eligible_documents document
    join public.organization_memberships membership
      on membership.organization_id = document.organization_id
      and membership.status = 'ACTIVE'
    where membership.role = 'OWNER'
      or (
        membership.role = 'MANAGER'
        and exists (
          select 1
          from public.employee_branch_assignments employee_assignment
          join public.manager_branch_assignments manager_assignment
            on manager_assignment.organization_id = document.organization_id
            and manager_assignment.manager_membership_id = membership.id
            and manager_assignment.branch_id = employee_assignment.branch_id
            and manager_assignment.start_date <= p_today
            and (manager_assignment.end_date is null or manager_assignment.end_date >= p_today)
          where employee_assignment.organization_id = document.organization_id
            and employee_assignment.employee_id = document.employee_id
            and employee_assignment.start_date <= p_today
            and (employee_assignment.end_date is null or employee_assignment.end_date >= p_today)
        )
      )
  ), inserted as (
    insert into public.notifications (
      organization_id, recipient_user_id, notification_type, title, body,
      payload, deduplication_key
    )
    select
      organization_id,
      recipient_user_id,
      'DOCUMENT_EXPIRING'::public.notification_type,
      case when threshold = 'EXPIRED' then 'Belgenin süresi geçti' else 'Belge süresi yaklaşıyor' end,
      case
        when threshold = 'EXPIRED' then document_type_name || ' belgesinin süresi geçti.'
        else document_type_name || ' belgesinin süresinin dolmasına ' || threshold || ' gün kaldı.'
      end,
      jsonb_build_object(
        'target', 'document',
        'documentId', document_id,
        'employeeId', employee_id,
        'expiresOn', expires_on,
        'threshold', threshold
      ),
      'document-expiry:' || document_id::text || ':' || version::text || ':' || threshold
    from recipients
    on conflict (organization_id, recipient_user_id, deduplication_key) do nothing
    returning id
  )
  select count(*)::integer into notifications_created from inserted;

  select count(*)::integer into documents_matched
  from (
    select distinct document.id as document_id
    from public.employee_documents document
    join public.document_types document_type
      on document_type.id = document.document_type_id
      and document_type.organization_id = document.organization_id
    join public.employees employee
      on employee.id = document.employee_id
      and employee.organization_id = document.organization_id
      and employee.status = 'ACTIVE'
    join public.organizations organization
      on organization.id = document.organization_id
      and organization.is_active
    where document.status = 'CURRENT'
      and document.expires_on is not null
      and (
        document.expires_on < p_today
        or document.expires_on - p_today = any(document_type.reminder_days)
      )
  ) matched_documents;

  return jsonb_build_object(
    'documentsMatched', documents_matched,
    'notificationsCreated', notifications_created
  );
end;
$$;

revoke all on function public.detect_expiring_documents(date) from public, anon, authenticated;
grant execute on function public.detect_expiring_documents(date) to service_role;

revoke all on function private.validate_employee_document() from public;
revoke all on function private.guard_employee_document_history() from public;
revoke all on function private.guard_document_type_tenant() from public;
revoke all on function private.valid_document_reminder_days(integer[]) from public;
