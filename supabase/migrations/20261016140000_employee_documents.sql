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

revoke all on function private.validate_employee_document() from public;
revoke all on function private.guard_employee_document_history() from public;
revoke all on function private.guard_document_type_tenant() from public;
revoke all on function private.valid_document_reminder_days(integer[]) from public;
