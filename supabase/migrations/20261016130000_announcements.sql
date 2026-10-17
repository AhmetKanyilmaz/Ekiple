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

create or replace function private.guard_published_announcement()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (to_jsonb(new) - array['withdrawn_at', 'withdrawn_by', 'withdrawal_reason'])
      is distinct from
      (to_jsonb(old) - array['withdrawn_at', 'withdrawn_by', 'withdrawal_reason'])
    or old.withdrawn_at is not null
    or new.withdrawn_at is null
    or new.withdrawn_by is null
    or new.withdrawal_reason is null then
    raise exception using errcode = 'P0001', message = 'published announcement content is immutable';
  end if;

  return new;
end;
$$;

create trigger announcements_guard_published_content
before update on public.announcements
for each row execute function private.guard_published_announcement();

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
    or (
      exists (
        select 1
        from public.announcement_branches target
        where target.announcement_id = target_announcement_id
          and target.organization_id = target_organization_id
      )
      and not exists (
        select 1
        from public.announcement_branches target
        where target.announcement_id = target_announcement_id
          and target.organization_id = target_organization_id
          and not private.has_manager_branch_scope(target_organization_id, target.branch_id)
      )
    );
$$;

revoke all on function private.validate_announcement_recipient() from public;
revoke all on function private.guard_announcement_recipient_history() from public;
revoke all on function private.guard_published_announcement() from public;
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

create or replace function public.publish_announcement(
  p_title text,
  p_body text,
  p_target_type public.announcement_target_type,
  p_branch_ids uuid[],
  p_expires_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_membership public.organization_memberships%rowtype;
  target_announcement_id uuid;
  target_notification_id uuid;
  target_local_date date;
  target_recipient record;
  requested_branch_count integer;
begin
  select membership.*
  into caller_membership
  from public.organization_memberships membership
  join public.organizations organization on organization.id = membership.organization_id
  where membership.user_id = (select auth.uid())
    and membership.status = 'ACTIVE'
    and organization.is_active;

  if not found or caller_membership.role not in ('OWNER', 'MANAGER') then
    raise exception using errcode = '42501', message = 'not authorized to publish announcements';
  end if;

  if not public.check_api_rate_limit(
    extensions.digest(
      pg_catalog.convert_to('announcement-publish-rpc:' || (select auth.uid())::text, 'UTF8'),
      'sha256'
    ),
    5,
    60
  ) then
    raise exception using errcode = 'P0003', message = 'announcement publication rate limit exceeded';
  end if;

  if p_title is null or char_length(btrim(p_title)) not between 2 and 160
    or p_body is null or char_length(btrim(p_body)) not between 2 and 5000 then
    raise exception using errcode = '22023', message = 'invalid announcement content';
  end if;
  if p_expires_at is not null and p_expires_at <= statement_timestamp() then
    raise exception using errcode = '22023', message = 'announcement expiry must be in the future';
  end if;

  p_branch_ids := coalesce(p_branch_ids, array[]::uuid[]);
  select count(distinct branch_id)::integer
  into requested_branch_count
  from unnest(p_branch_ids) branch_id;
  if requested_branch_count <> cardinality(p_branch_ids) then
    raise exception using errcode = '22023', message = 'announcement branch targets must be unique';
  end if;

  if p_target_type = 'ORGANIZATION' then
    if cardinality(p_branch_ids) <> 0 then
      raise exception using errcode = '22023', message = 'organization announcement cannot include branches';
    end if;
    if caller_membership.role <> 'OWNER' then
      raise exception using errcode = '42501', message = 'only owners can publish organization announcements';
    end if;
  elsif p_target_type = 'BRANCHES' then
    if cardinality(p_branch_ids) = 0 then
      raise exception using errcode = '22023', message = 'branch announcement requires a target';
    end if;
    if (
      select count(*)
      from public.branches branch
      where branch.organization_id = caller_membership.organization_id
        and branch.id = any(p_branch_ids)
        and branch.is_active
    ) <> cardinality(p_branch_ids) then
      raise exception using errcode = 'P0002', message = 'announcement branch target not found';
    end if;
    if caller_membership.role = 'MANAGER' and exists (
      select 1
      from unnest(p_branch_ids) branch_id
      where not private.has_manager_branch_scope(caller_membership.organization_id, branch_id)
    ) then
      raise exception using errcode = '42501', message = 'manager branch scope does not cover all targets';
    end if;
  else
    raise exception using errcode = '22023', message = 'invalid announcement target type';
  end if;

  insert into public.announcements (
    organization_id, title, body, target_type, expires_at, created_by
  ) values (
    caller_membership.organization_id, btrim(p_title), btrim(p_body),
    p_target_type, p_expires_at, (select auth.uid())
  ) returning id into target_announcement_id;

  if p_target_type = 'BRANCHES' then
    insert into public.announcement_branches (announcement_id, organization_id, branch_id)
    select target_announcement_id, caller_membership.organization_id, branch_id
    from unnest(p_branch_ids) branch_id;
  end if;

  target_local_date := private.organization_local_date(caller_membership.organization_id);
  for target_recipient in
    select distinct membership.id as membership_id, membership.user_id
    from public.employees employee
    join public.organization_memberships membership
      on membership.id = employee.membership_id
      and membership.organization_id = employee.organization_id
    where employee.organization_id = caller_membership.organization_id
      and employee.status = 'ACTIVE'
      and membership.status = 'ACTIVE'
      and (
        p_target_type = 'ORGANIZATION'
        or exists (
          select 1
          from public.employee_branch_assignments assignment
          where assignment.organization_id = employee.organization_id
            and assignment.employee_id = employee.id
            and assignment.branch_id = any(p_branch_ids)
            and assignment.start_date <= target_local_date
            and (assignment.end_date is null or assignment.end_date >= target_local_date)
        )
      )
  loop
    insert into public.notifications (
      organization_id, recipient_user_id, notification_type, title, body,
      payload, deduplication_key
    ) values (
      caller_membership.organization_id, target_recipient.user_id,
      'ANNOUNCEMENT', btrim(p_title), 'Yeni bir duyuru yayınlandı.',
      jsonb_build_object('target', 'announcement', 'announcementId', target_announcement_id),
      'announcement:' || target_announcement_id::text
    ) returning id into target_notification_id;

    insert into public.announcement_recipients (
      organization_id, announcement_id, membership_id, recipient_user_id, notification_id
    ) values (
      caller_membership.organization_id, target_announcement_id,
      target_recipient.membership_id, target_recipient.user_id, target_notification_id
    );
  end loop;

  return target_announcement_id;
end;
$$;

create or replace function public.withdraw_announcement(
  p_announcement_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_membership public.organization_memberships%rowtype;
  target_announcement public.announcements%rowtype;
begin
  select membership.*
  into caller_membership
  from public.organization_memberships membership
  join public.organizations organization on organization.id = membership.organization_id
  where membership.user_id = (select auth.uid())
    and membership.status = 'ACTIVE'
    and organization.is_active;

  if not found or caller_membership.role <> 'OWNER' then
    raise exception using errcode = '42501', message = 'only owners can withdraw announcements';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) not between 10 and 1000 then
    raise exception using errcode = '22023', message = 'withdrawal reason is invalid';
  end if;

  select announcement.*
  into target_announcement
  from public.announcements announcement
  where announcement.id = p_announcement_id
    and announcement.organization_id = caller_membership.organization_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'announcement not found';
  end if;
  if target_announcement.withdrawn_at is not null then
    raise exception using errcode = '23514', message = 'announcement is already withdrawn';
  end if;

  update public.announcements
  set withdrawn_at = statement_timestamp(),
      withdrawn_by = (select auth.uid()),
      withdrawal_reason = btrim(p_reason)
  where id = target_announcement.id;
end;
$$;

create or replace function public.list_managed_announcements(
  p_announcement_id uuid default null
)
returns table (
  id uuid,
  title text,
  body text,
  target_type public.announcement_target_type,
  published_at timestamptz,
  expires_at timestamptz,
  withdrawn_at timestamptz,
  withdrawal_reason text,
  branch_ids uuid[],
  recipient_count bigint,
  read_count bigint
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_membership public.organization_memberships%rowtype;
begin
  select membership.*
  into caller_membership
  from public.organization_memberships membership
  join public.organizations organization on organization.id = membership.organization_id
  where membership.user_id = (select auth.uid())
    and membership.status = 'ACTIVE'
    and organization.is_active;

  if not found or caller_membership.role not in ('OWNER', 'MANAGER') then
    raise exception using errcode = '42501', message = 'not authorized to report announcements';
  end if;

  return query
  select
    announcement.id,
    announcement.title,
    announcement.body,
    announcement.target_type,
    announcement.published_at,
    announcement.expires_at,
    announcement.withdrawn_at,
    announcement.withdrawal_reason,
    coalesce((
      select array_agg(target.branch_id order by target.branch_id)
      from public.announcement_branches target
      where target.announcement_id = announcement.id
    ), array[]::uuid[]),
    (select count(*) from public.announcement_recipients recipient where recipient.announcement_id = announcement.id),
    (select count(*) from public.announcement_recipients recipient where recipient.announcement_id = announcement.id and recipient.read_at is not null)
  from public.announcements announcement
  where announcement.organization_id = caller_membership.organization_id
    and (p_announcement_id is null or announcement.id = p_announcement_id)
    and (
      caller_membership.role = 'OWNER'
      or (
        announcement.target_type = 'BRANCHES'
        and exists (
          select 1 from public.announcement_branches target
          where target.announcement_id = announcement.id
        )
        and not exists (
          select 1 from public.announcement_branches target
          where target.announcement_id = announcement.id
            and not private.has_manager_branch_scope(announcement.organization_id, target.branch_id)
        )
      )
    )
  order by announcement.published_at desc;
end;
$$;

create or replace function public.mark_announcement_read(
  p_announcement_id uuid
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_recipient public.announcement_recipients%rowtype;
begin
  select recipient.*
  into target_recipient
  from public.announcement_recipients recipient
  where recipient.announcement_id = p_announcement_id
    and recipient.recipient_user_id = (select auth.uid())
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'announcement recipient not found';
  end if;

  if target_recipient.read_at is null then
    update public.announcement_recipients
    set read_at = statement_timestamp()
    where id = target_recipient.id
    returning * into target_recipient;
  end if;

  if target_recipient.notification_id is not null then
    update public.notifications
    set read_at = coalesce(read_at, target_recipient.read_at)
    where id = target_recipient.notification_id
      and recipient_user_id = (select auth.uid());
  end if;

  return target_recipient.read_at;
end;
$$;

revoke all on function public.publish_announcement(text, text, public.announcement_target_type, uuid[], timestamptz) from public;
revoke all on function public.withdraw_announcement(uuid, text) from public;
revoke all on function public.mark_announcement_read(uuid) from public;
revoke all on function public.list_managed_announcements(uuid) from public;
grant execute on function public.publish_announcement(text, text, public.announcement_target_type, uuid[], timestamptz) to authenticated;
grant execute on function public.withdraw_announcement(uuid, text) to authenticated;
grant execute on function public.mark_announcement_read(uuid) to authenticated;
grant execute on function public.list_managed_announcements(uuid) to authenticated;
