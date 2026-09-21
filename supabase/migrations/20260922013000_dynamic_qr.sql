create table public.qr_entry_points (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  branch_id uuid not null,
  name text not null,
  security_version integer not null default 1,
  is_active boolean not null default true,
  deactivated_at timestamptz,
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  constraint qr_entry_points_id_organization_unique unique (id, organization_id),
  constraint qr_entry_points_branch_tenant_fkey foreign key (branch_id, organization_id)
    references public.branches (id, organization_id) on delete restrict,
  constraint qr_entry_points_name_length check (char_length(btrim(name)) between 2 and 120),
  constraint qr_entry_points_security_version check (security_version > 0),
  constraint qr_entry_points_deactivation_state check (
    (is_active and deactivated_at is null)
    or (not is_active and deactivated_at is not null)
  )
);

create unique index qr_entry_points_active_name_unique_idx
on public.qr_entry_points (organization_id, branch_id, lower(btrim(name)))
where is_active;

create table public.qr_pairing_links (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  entry_point_id uuid not null,
  token_hash bytea not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default statement_timestamp(),
  constraint qr_pairing_links_entry_tenant_fkey foreign key (entry_point_id, organization_id)
    references public.qr_entry_points (id, organization_id) on delete restrict,
  constraint qr_pairing_links_expiry check (expires_at > created_at),
  constraint qr_pairing_links_token_hash_unique unique (token_hash)
);

create table public.qr_display_devices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  entry_point_id uuid not null,
  name text not null,
  credential_hash bytea not null,
  last_seen_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid references auth.users (id) on delete restrict,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  constraint qr_display_devices_entry_tenant_fkey foreign key (entry_point_id, organization_id)
    references public.qr_entry_points (id, organization_id) on delete restrict,
  constraint qr_display_devices_name_length check (char_length(btrim(name)) between 2 and 120),
  constraint qr_display_devices_credential_hash_unique unique (credential_hash)
);

create table private.api_rate_limits (
  key_hash bytea not null,
  bucket_start timestamptz not null,
  request_count integer not null,
  primary key (key_hash, bucket_start),
  constraint api_rate_limits_positive_count check (request_count > 0)
);

create index qr_pairing_links_expiry_idx on public.qr_pairing_links (expires_at);
create index qr_display_devices_entry_idx on public.qr_display_devices (organization_id, entry_point_id);

create trigger qr_entry_points_set_updated_at before update on public.qr_entry_points
for each row execute function private.set_updated_at();
create trigger qr_display_devices_set_updated_at before update on public.qr_display_devices
for each row execute function private.set_updated_at();
create trigger qr_entry_points_reject_delete before delete on public.qr_entry_points
for each row execute function private.reject_row_change();
create trigger qr_pairing_links_reject_delete before delete on public.qr_pairing_links
for each row execute function private.reject_row_change();
create trigger qr_display_devices_reject_delete before delete on public.qr_display_devices
for each row execute function private.reject_row_change();

create or replace function private.write_qr_audit_log()
returns trigger language plpgsql security definer set search_path = '' as $$
declare request_headers jsonb;
begin
  begin request_headers := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then request_headers := null; end;
  insert into public.audit_logs (
    organization_id, actor_user_id, actor_type, action, resource_type,
    resource_id, request_id, before_state, after_state
  ) values (
    coalesce(new.organization_id, old.organization_id),
    (select auth.uid()),
    case when (select auth.uid()) is null then 'SYSTEM' else 'USER' end,
    upper(tg_table_name || '_' || tg_op), tg_table_name,
    coalesce(new.id, old.id),
    coalesce(request_headers ->> 'x-request-id', gen_random_uuid()::text),
    case when tg_op = 'INSERT' then null else jsonb_build_object(
      'isActive', to_jsonb(old) -> 'is_active',
      'revoked', (to_jsonb(old) ->> 'revoked_at') is not null,
      'used', (to_jsonb(old) ->> 'used_at') is not null
    ) end,
    jsonb_build_object(
      'isActive', to_jsonb(new) -> 'is_active',
      'revoked', (to_jsonb(new) ->> 'revoked_at') is not null,
      'used', (to_jsonb(new) ->> 'used_at') is not null
    )
  );
  return new;
end;
$$;

create trigger qr_entry_points_write_audit after insert or update on public.qr_entry_points
for each row execute function private.write_qr_audit_log();
create trigger qr_pairing_links_write_audit after insert or update on public.qr_pairing_links
for each row execute function private.write_qr_audit_log();
create trigger qr_display_devices_write_audit after insert or update of revoked_at on public.qr_display_devices
for each row execute function private.write_qr_audit_log();

alter table public.qr_entry_points enable row level security;
alter table public.qr_pairing_links enable row level security;
alter table public.qr_display_devices enable row level security;

create policy qr_entry_points_select_authorized on public.qr_entry_points
for select to authenticated using (
  (select private.is_organization_owner(organization_id))
  or (select private.has_manager_branch_scope(organization_id, branch_id))
);

create policy qr_display_devices_select_authorized on public.qr_display_devices
for select to authenticated using (
  exists (
    select 1 from public.qr_entry_points entry_point
    where entry_point.id = entry_point_id
      and (
        (select private.is_organization_owner(entry_point.organization_id))
        or (select private.has_manager_branch_scope(entry_point.organization_id, entry_point.branch_id))
      )
  )
);

revoke all on table public.qr_entry_points from anon, authenticated;
revoke all on table public.qr_pairing_links from anon, authenticated;
revoke all on table public.qr_display_devices from anon, authenticated;
grant select on table public.qr_entry_points to authenticated;
grant select on table public.qr_display_devices to authenticated;

create or replace function public.create_qr_entry_point(p_branch_id uuid, p_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare target_organization_id uuid; target_id uuid;
begin
  select organization_id into target_organization_id from public.branches
  where id = p_branch_id and is_active;
  if target_organization_id is null then
    raise exception using errcode = 'P0002', message = 'active branch not found';
  end if;
  if not private.can_manage_workforce_branch(target_organization_id, p_branch_id) then
    raise exception using errcode = '42501', message = 'not authorized for branch';
  end if;
  insert into public.qr_entry_points (organization_id, branch_id, name, created_by)
  values (target_organization_id, p_branch_id, btrim(p_name), (select auth.uid()))
  returning id into target_id;
  return target_id;
end;
$$;

create or replace function public.configure_qr_entry_point(
  p_entry_point_id uuid,
  p_is_active boolean,
  p_rotate_security boolean default false
)
returns void language plpgsql security definer set search_path = '' as $$
declare target_organization_id uuid; target_branch_id uuid;
begin
  select organization_id, branch_id into target_organization_id, target_branch_id
  from public.qr_entry_points where id = p_entry_point_id;
  if target_organization_id is null then
    raise exception using errcode = 'P0002', message = 'entry point not found';
  end if;
  if not private.can_manage_workforce_branch(target_organization_id, target_branch_id) then
    raise exception using errcode = '42501', message = 'not authorized for entry point';
  end if;
  update public.qr_entry_points
  set is_active = p_is_active,
      deactivated_at = case when p_is_active then null else statement_timestamp() end,
      security_version = security_version + case when p_rotate_security then 1 else 0 end
  where id = p_entry_point_id;
end;
$$;

create or replace function public.create_qr_pairing_link(
  p_entry_point_id uuid,
  p_token_hash bytea,
  p_expires_at timestamptz
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare target_organization_id uuid; target_branch_id uuid; target_id uuid;
begin
  select organization_id, branch_id into target_organization_id, target_branch_id
  from public.qr_entry_points where id = p_entry_point_id and is_active;
  if target_organization_id is null then
    raise exception using errcode = 'P0002', message = 'active entry point not found';
  end if;
  if not private.can_manage_workforce_branch(target_organization_id, target_branch_id) then
    raise exception using errcode = '42501', message = 'not authorized for entry point';
  end if;
  if p_expires_at > statement_timestamp() + interval '15 minutes'
    or p_expires_at <= statement_timestamp() then
    raise exception using errcode = '23514', message = 'invalid pairing expiry';
  end if;
  insert into public.qr_pairing_links (
    organization_id, entry_point_id, token_hash, expires_at, created_by
  ) values (
    target_organization_id, p_entry_point_id, p_token_hash, p_expires_at, (select auth.uid())
  ) returning id into target_id;
  return target_id;
end;
$$;

create or replace function public.consume_qr_pairing_link(
  p_link_id uuid,
  p_token_hash bytea,
  p_device_name text,
  p_credential_hash bytea
)
returns table(device_id uuid, entry_point_id uuid, entry_point_name text)
language plpgsql security definer set search_path = '' as $$
declare pairing public.qr_pairing_links%rowtype; target_device_id uuid; target_name text;
begin
  update public.qr_pairing_links link
  set used_at = statement_timestamp()
  where link.id = p_link_id
    and link.token_hash = p_token_hash
    and link.used_at is null
    and link.expires_at > statement_timestamp()
  returning link.* into pairing;
  if not found then
    raise exception using errcode = 'P0002', message = 'valid pairing link not found';
  end if;
  select entry.name into target_name from public.qr_entry_points entry
  where entry.id = pairing.entry_point_id and entry.is_active;
  if target_name is null then
    raise exception using errcode = 'P0002', message = 'active entry point not found';
  end if;
  insert into public.qr_display_devices (
    organization_id, entry_point_id, name, credential_hash
  ) values (
    pairing.organization_id, pairing.entry_point_id, btrim(p_device_name), p_credential_hash
  ) returning id into target_device_id;
  return query select target_device_id, pairing.entry_point_id, target_name;
end;
$$;

create or replace function public.authenticate_qr_display(
  p_device_id uuid,
  p_credential_hash bytea
)
returns table(
  entry_point_id uuid,
  entry_point_name text,
  branch_id uuid,
  branch_name text,
  security_version integer
)
language plpgsql security definer set search_path = '' as $$
begin
  update public.qr_display_devices device
  set last_seen_at = statement_timestamp()
  from public.qr_entry_points entry_point, public.branches branch
  where device.id = p_device_id
    and device.credential_hash = p_credential_hash
    and device.revoked_at is null
    and entry_point.id = device.entry_point_id
    and entry_point.is_active
    and branch.id = entry_point.branch_id
    and branch.is_active
  returning entry_point.id, entry_point.name, branch.id, branch.name,
    entry_point.security_version
  into entry_point_id, entry_point_name, branch_id, branch_name, security_version;
  if not found then
    raise exception using errcode = 'P0002', message = 'active display not found';
  end if;
  return next;
end;
$$;

create or replace function public.revoke_qr_display(p_device_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare target_organization_id uuid; target_branch_id uuid;
begin
  select device.organization_id, entry.branch_id
  into target_organization_id, target_branch_id
  from public.qr_display_devices device
  join public.qr_entry_points entry on entry.id = device.entry_point_id
  where device.id = p_device_id and device.revoked_at is null;
  if target_organization_id is null then
    raise exception using errcode = 'P0002', message = 'active display not found';
  end if;
  if not private.can_manage_workforce_branch(target_organization_id, target_branch_id) then
    raise exception using errcode = '42501', message = 'not authorized for display';
  end if;
  update public.qr_display_devices
  set revoked_at = statement_timestamp(), revoked_by = (select auth.uid())
  where id = p_device_id;
end;
$$;

create or replace function public.check_api_rate_limit(
  p_key_hash bytea,
  p_limit integer,
  p_window_seconds integer
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare target_bucket timestamptz; target_count integer;
begin
  if p_limit < 1 or p_limit > 1000 or p_window_seconds < 1 or p_window_seconds > 3600 then
    raise exception using errcode = '23514', message = 'invalid rate limit configuration';
  end if;
  target_bucket := to_timestamp(
    floor(extract(epoch from statement_timestamp()) / p_window_seconds) * p_window_seconds
  );
  insert into private.api_rate_limits (key_hash, bucket_start, request_count)
  values (p_key_hash, target_bucket, 1)
  on conflict (key_hash, bucket_start) do update
    set request_count = private.api_rate_limits.request_count + 1
  returning request_count into target_count;
  return target_count <= p_limit;
end;
$$;

revoke all on function public.create_qr_entry_point(uuid, text) from public;
revoke all on function public.configure_qr_entry_point(uuid, boolean, boolean) from public;
revoke all on function public.create_qr_pairing_link(uuid, bytea, timestamptz) from public;
revoke all on function public.consume_qr_pairing_link(uuid, bytea, text, bytea) from public;
revoke all on function public.authenticate_qr_display(uuid, bytea) from public;
revoke all on function public.revoke_qr_display(uuid) from public;
revoke all on function public.check_api_rate_limit(bytea, integer, integer) from public;

grant execute on function public.create_qr_entry_point(uuid, text) to authenticated;
grant execute on function public.configure_qr_entry_point(uuid, boolean, boolean) to authenticated;
grant execute on function public.create_qr_pairing_link(uuid, bytea, timestamptz) to authenticated;
grant execute on function public.revoke_qr_display(uuid) to authenticated;
grant execute on function public.consume_qr_pairing_link(uuid, bytea, text, bytea) to anon, authenticated;
grant execute on function public.authenticate_qr_display(uuid, bytea) to anon, authenticated;
grant execute on function public.check_api_rate_limit(bytea, integer, integer) to anon, authenticated;
