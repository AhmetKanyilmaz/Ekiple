create table public.employee_activation_tokens (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  employee_id uuid not null references public.employees (id) on delete restrict,
  user_id uuid not null references auth.users (id) on delete restrict,
  token_hash text not null unique,
  expires_at timestamptz not null,
  claimed_at timestamptz,
  claim_hash text,
  used_at timestamptz,
  revoked_at timestamptz,
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default statement_timestamp(),
  constraint employee_activation_token_hash_format check (
    token_hash ~ '^[0-9a-f]{64}$'
  ),
  constraint employee_activation_claim_hash_format check (
    claim_hash is null or claim_hash ~ '^[0-9a-f]{64}$'
  ),
  constraint employee_activation_claim_pair check (
    (claimed_at is null) = (claim_hash is null)
  ),
  constraint employee_activation_expiry_after_creation check (
    expires_at > created_at
  ),
  constraint employee_activation_terminal_state check (
    used_at is null or revoked_at is null
  )
);

create index employee_activation_employee_idx
on public.employee_activation_tokens (organization_id, employee_id, created_at desc);

create index employee_activation_expiry_idx
on public.employee_activation_tokens (expires_at)
where used_at is null and revoked_at is null;

create trigger employee_activation_tokens_reject_delete
before delete on public.employee_activation_tokens
for each row execute function private.reject_row_change();

create or replace function private.write_employee_activation_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_headers jsonb;
begin
  begin
    request_headers := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    request_headers := null;
  end;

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
    new.organization_id,
    (select auth.uid()),
    case when (select auth.uid()) is null then 'SYSTEM' else 'USER' end,
    case
      when tg_op = 'INSERT' then 'EMPLOYEE_ACTIVATION_ISSUED'
      when new.used_at is not null and old.used_at is null then 'EMPLOYEE_ACTIVATION_USED'
      when new.revoked_at is not null and old.revoked_at is null then 'EMPLOYEE_ACTIVATION_REVOKED'
      else 'EMPLOYEE_ACTIVATION_UPDATED'
    end,
    'employee_activation_token',
    new.id,
    coalesce(request_headers ->> 'x-request-id', gen_random_uuid()::text),
    case when tg_op = 'INSERT' then null else jsonb_build_object(
      'claimed', old.claimed_at is not null,
      'used', old.used_at is not null,
      'revoked', old.revoked_at is not null
    ) end,
    jsonb_build_object(
      'employeeId', new.employee_id,
      'expiresAt', new.expires_at,
      'claimed', new.claimed_at is not null,
      'used', new.used_at is not null,
      'revoked', new.revoked_at is not null
    )
  );

  return new;
end;
$$;

revoke all on function private.write_employee_activation_audit_log() from public;

create trigger employee_activation_tokens_write_audit
after insert or update of used_at, revoked_at on public.employee_activation_tokens
for each row execute function private.write_employee_activation_audit_log();

alter table public.employee_activation_tokens enable row level security;

revoke all on table public.employee_activation_tokens from anon, authenticated;
grant select, insert, update on table public.employee_activation_tokens to service_role;

create or replace function public.issue_employee_activation(
  p_employee_id uuid,
  p_token_hash text,
  p_expires_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_organization_id uuid;
  target_user_id uuid;
  target_membership_role public.membership_role;
  target_membership_status public.membership_status;
  target_employee_status public.employee_status;
  activation_id uuid;
begin
  if p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '23514', message = 'invalid activation token hash';
  end if;

  if p_expires_at <= statement_timestamp() + interval '5 minutes'
    or p_expires_at > statement_timestamp() + interval '7 days' then
    raise exception using errcode = '23514', message = 'invalid activation expiry';
  end if;

  select employee.organization_id,
         membership.user_id,
         membership.role,
         membership.status,
         employee.status
  into target_organization_id,
       target_user_id,
       target_membership_role,
       target_membership_status,
       target_employee_status
  from public.employees employee
  join public.organization_memberships membership
    on membership.id = employee.membership_id
   and membership.organization_id = employee.organization_id
  where employee.id = p_employee_id;

  if target_organization_id is null then
    raise exception using errcode = 'P0002', message = 'employee membership not found';
  end if;

  if target_employee_status <> 'ACTIVE'
    or target_membership_status <> 'INVITED' then
    raise exception using errcode = '23514', message = 'employee is not awaiting activation';
  end if;

  if not private.is_organization_owner(target_organization_id)
    and not private.manager_can_manage_employee(target_organization_id, p_employee_id) then
    raise exception using errcode = '42501', message = 'not authorized for employee';
  end if;

  if target_membership_role = 'MANAGER'
    and not private.is_organization_owner(target_organization_id) then
    raise exception using errcode = '42501', message = 'only owner can activate a manager';
  end if;

  update public.employee_activation_tokens
  set revoked_at = statement_timestamp(),
      claimed_at = null,
      claim_hash = null
  where employee_id = p_employee_id
    and used_at is null
    and revoked_at is null;

  insert into public.employee_activation_tokens (
    organization_id,
    employee_id,
    user_id,
    token_hash,
    expires_at,
    created_by
  ) values (
    target_organization_id,
    p_employee_id,
    target_user_id,
    p_token_hash,
    p_expires_at,
    (select auth.uid())
  )
  returning id into activation_id;

  return activation_id;
end;
$$;

revoke all on function public.issue_employee_activation(uuid, text, timestamptz) from public;
grant execute on function public.issue_employee_activation(uuid, text, timestamptz) to authenticated;
grant execute on function public.check_api_rate_limit(bytea, integer, integer) to service_role;
