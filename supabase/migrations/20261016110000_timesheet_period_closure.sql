create type public.timesheet_period_status as enum ('OPEN', 'CLOSED');

create table public.timesheet_periods (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  branch_id uuid not null,
  period_month date not null,
  status public.timesheet_period_status not null default 'OPEN',
  current_version integer not null default 0,
  closed_at timestamptz,
  closed_by uuid references auth.users(id),
  reopened_at timestamptz,
  reopened_by uuid references auth.users(id),
  reopen_reason text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  constraint timesheet_periods_id_organization_key unique (id, organization_id),
  constraint timesheet_periods_branch_tenant_fkey foreign key (branch_id, organization_id)
    references public.branches(id, organization_id),
  constraint timesheet_periods_identity_key unique (organization_id, branch_id, period_month),
  constraint timesheet_periods_month_start check (period_month = date_trunc('month', period_month)::date),
  constraint timesheet_periods_version_nonnegative check (current_version >= 0),
  constraint timesheet_periods_reopen_reason_length check (
    reopen_reason is null or char_length(btrim(reopen_reason)) between 10 and 500
  )
);

create table public.timesheet_snapshots (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  period_id uuid not null,
  version integer not null,
  employee_id uuid not null,
  summary jsonb not null,
  content_hash text not null,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default statement_timestamp(),
  constraint timesheet_snapshots_period_tenant_fkey foreign key (period_id, organization_id)
    references public.timesheet_periods(id, organization_id),
  constraint timesheet_snapshots_employee_tenant_fkey foreign key (employee_id, organization_id)
    references public.employees(id, organization_id),
  constraint timesheet_snapshots_identity_key unique (period_id, version, employee_id),
  constraint timesheet_snapshots_version_positive check (version > 0),
  constraint timesheet_snapshots_summary_object check (jsonb_typeof(summary) = 'object'),
  constraint timesheet_snapshots_hash_shape check (content_hash ~ '^[a-f0-9]{64}$')
);

create index timesheet_periods_branch_month_idx
on public.timesheet_periods (organization_id, branch_id, period_month desc);

create index timesheet_snapshots_period_version_idx
on public.timesheet_snapshots (period_id, version desc);

create trigger timesheet_periods_set_updated_at
before update on public.timesheet_periods
for each row execute function private.set_updated_at();

create trigger timesheet_periods_write_audit_log
after insert or update on public.timesheet_periods
for each row execute function private.write_tenant_audit_log();

create trigger timesheet_snapshots_reject_change
before update or delete on public.timesheet_snapshots
for each row execute function private.reject_row_change();

alter table public.timesheet_periods enable row level security;
alter table public.timesheet_snapshots enable row level security;

create policy timesheet_periods_select_authorized
on public.timesheet_periods
for select
to authenticated
using (
  (select private.is_organization_owner(organization_id))
  or (select private.has_manager_branch_scope(organization_id, branch_id))
);

create policy timesheet_snapshots_select_authorized
on public.timesheet_snapshots
for select
to authenticated
using (
  exists (
    select 1
    from public.timesheet_periods period
    where period.id = period_id
      and period.organization_id = organization_id
      and (
        private.is_organization_owner(period.organization_id)
        or private.has_manager_branch_scope(period.organization_id, period.branch_id)
      )
  )
);

revoke all on table public.timesheet_periods from anon, authenticated;
revoke all on table public.timesheet_snapshots from anon, authenticated;

grant select on table public.timesheet_periods to authenticated;
grant select on table public.timesheet_snapshots to authenticated;
