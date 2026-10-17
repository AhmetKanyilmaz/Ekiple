create type public.announcement_target_type as enum (
  'ORGANIZATION',
  'BRANCHES'
);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  title text not null,
  body text not null,
  target_type public.announcement_target_type not null,
  expires_at timestamptz,
  created_by uuid not null references auth.users (id) on delete restrict,
  published_at timestamptz not null default statement_timestamp(),
  withdrawn_at timestamptz,
  withdrawn_by uuid references auth.users (id) on delete restrict,
  withdrawal_reason text,
  constraint announcements_id_organization_unique unique (id, organization_id),
  constraint announcements_title_length check (char_length(btrim(title)) between 2 and 160),
  constraint announcements_body_length check (char_length(btrim(body)) between 2 and 5000),
  constraint announcements_expiry_after_publish check (
    expires_at is null or expires_at > published_at
  ),
  constraint announcements_withdrawal_state check (
    (withdrawn_at is null and withdrawn_by is null and withdrawal_reason is null)
    or (
      withdrawn_at is not null
      and withdrawn_by is not null
      and char_length(btrim(withdrawal_reason)) between 10 and 1000
    )
  )
);

create index announcements_organization_published_idx
on public.announcements (organization_id, published_at desc);

create table public.announcement_branches (
  announcement_id uuid not null,
  organization_id uuid not null,
  branch_id uuid not null,
  created_at timestamptz not null default statement_timestamp(),
  primary key (announcement_id, branch_id),
  constraint announcement_branches_announcement_tenant_fkey foreign key (
    announcement_id,
    organization_id
  ) references public.announcements (id, organization_id) on delete restrict,
  constraint announcement_branches_branch_tenant_fkey foreign key (
    branch_id,
    organization_id
  ) references public.branches (id, organization_id) on delete restrict
);

create index announcement_branches_branch_idx
on public.announcement_branches (organization_id, branch_id, announcement_id);

create table public.announcement_recipients (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  announcement_id uuid not null,
  membership_id uuid not null,
  recipient_user_id uuid not null references auth.users (id) on delete restrict,
  notification_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default statement_timestamp(),
  constraint announcement_recipients_announcement_tenant_fkey foreign key (
    announcement_id,
    organization_id
  ) references public.announcements (id, organization_id) on delete restrict,
  constraint announcement_recipients_membership_tenant_fkey foreign key (
    membership_id,
    organization_id
  ) references public.organization_memberships (id, organization_id) on delete restrict,
  constraint announcement_recipients_notification_tenant_fkey foreign key (
    notification_id,
    organization_id
  ) references public.notifications (id, organization_id) on delete restrict,
  constraint announcement_recipients_announcement_membership_unique unique (
    announcement_id,
    membership_id
  ),
  constraint announcement_recipients_notification_unique unique (notification_id)
);

create index announcement_recipients_user_feed_idx
on public.announcement_recipients (recipient_user_id, read_at, created_at desc);

create or replace function private.validate_announcement_recipient()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.organization_memberships membership
    where membership.id = new.membership_id
      and membership.organization_id = new.organization_id
      and membership.user_id = new.recipient_user_id
  ) then
    raise exception using
      errcode = '23503',
      message = 'announcement recipient membership does not match user';
  end if;

  return new;
end;
$$;

create or replace function private.guard_announcement_recipient_history()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception using errcode = 'P0001', message = 'announcement recipients cannot be deleted';
  end if;

  if (to_jsonb(new) - 'read_at') is distinct from (to_jsonb(old) - 'read_at')
    or old.read_at is not null
    or new.read_at is null then
    raise exception using errcode = 'P0001', message = 'announcement recipient history is immutable';
  end if;

  return new;
end;
$$;

create trigger announcement_recipients_validate
before insert on public.announcement_recipients
for each row execute function private.validate_announcement_recipient();

create trigger announcement_recipients_guard_history
before update or delete on public.announcement_recipients
for each row execute function private.guard_announcement_recipient_history();

create trigger announcements_reject_delete
before delete on public.announcements
for each row execute function private.reject_row_change();

create trigger announcement_branches_reject_change
before update or delete on public.announcement_branches
for each row execute function private.reject_row_change();

create trigger announcements_write_audit_log
after insert or update on public.announcements
for each row execute function private.write_tenant_audit_log();

create or replace function private.can_read_announcement(
  target_announcement_id uuid,
  target_organization_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    private.is_organization_owner(target_organization_id)
    or exists (
      select 1
      from public.announcement_recipients recipient
      where recipient.announcement_id = target_announcement_id
        and recipient.organization_id = target_organization_id
        and recipient.recipient_user_id = (select auth.uid())
    )
    or exists (
      select 1
      from public.announcement_branches target
      where target.announcement_id = target_announcement_id
        and target.organization_id = target_organization_id
        and private.has_manager_branch_scope(target_organization_id, target.branch_id)
    );
$$;

revoke all on function private.validate_announcement_recipient() from public;
revoke all on function private.guard_announcement_recipient_history() from public;
revoke all on function private.can_read_announcement(uuid, uuid) from public;
grant execute on function private.can_read_announcement(uuid, uuid) to authenticated;

alter table public.announcements enable row level security;
alter table public.announcement_branches enable row level security;
alter table public.announcement_recipients enable row level security;

create policy announcements_select_authorized
on public.announcements
for select
to authenticated
using ((select private.can_read_announcement(id, organization_id)));

create policy announcement_branches_select_authorized
on public.announcement_branches
for select
to authenticated
using ((select private.can_read_announcement(announcement_id, organization_id)));

create policy announcement_recipients_select_authorized
on public.announcement_recipients
for select
to authenticated
using (
  recipient_user_id = (select auth.uid())
  or (select private.can_read_announcement(announcement_id, organization_id))
);

revoke all on table public.announcements from anon, authenticated;
revoke all on table public.announcement_branches from anon, authenticated;
revoke all on table public.announcement_recipients from anon, authenticated;

grant select on table public.announcements to authenticated;
grant select on table public.announcement_branches to authenticated;
grant select on table public.announcement_recipients to authenticated;
