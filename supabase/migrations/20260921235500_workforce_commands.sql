create or replace function private.validate_employee_branch_assignment_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.organization_id is distinct from old.organization_id
    or new.employee_id is distinct from old.employee_id
    or new.branch_id is distinct from old.branch_id
    or new.assignment_type is distinct from old.assignment_type
    or new.start_date is distinct from old.start_date
    or new.created_by is distinct from old.created_by then
    raise exception using
      errcode = '23514',
      message = 'historical employee assignment fields are immutable';
  end if;

  if old.end_date is not null and new.end_date is distinct from old.end_date then
    raise exception using
      errcode = '23514',
      message = 'ended employee assignments cannot be changed';
  end if;

  return new;
end;
$$;

revoke all on function private.validate_employee_branch_assignment_update() from public;

create trigger employee_branch_assignments_validate_update
before update on public.employee_branch_assignments
for each row execute function private.validate_employee_branch_assignment_update();

create or replace function private.prevent_manager_assignment_reopen()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.end_date is not null and new.end_date is distinct from old.end_date then
    raise exception using
      errcode = '23514',
      message = 'ended manager assignments cannot be changed';
  end if;
  return new;
end;
$$;

revoke all on function private.prevent_manager_assignment_reopen() from public;

create trigger manager_branch_assignments_prevent_reopen
before update on public.manager_branch_assignments
for each row execute function private.prevent_manager_assignment_reopen();

create or replace function private.can_manage_workforce_branch(
  target_organization_id uuid,
  target_branch_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    private.is_organization_owner(target_organization_id)
    or private.has_manager_branch_scope(target_organization_id, target_branch_id);
$$;

revoke all on function private.can_manage_workforce_branch(uuid, uuid) from public;
grant execute on function private.can_manage_workforce_branch(uuid, uuid) to authenticated;

create or replace function public.create_employee(
  p_branch_id uuid,
  p_full_name text,
  p_employee_number text,
  p_email text,
  p_phone text,
  p_job_title text,
  p_employment_start_date date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_organization_id uuid;
  target_employee_id uuid;
begin
  select branch.organization_id
  into target_organization_id
  from public.branches branch
  join public.organizations organization on organization.id = branch.organization_id
  where branch.id = p_branch_id
    and branch.is_active
    and organization.is_active;

  if target_organization_id is null then
    raise exception using errcode = 'P0002', message = 'active branch not found';
  end if;

  if not private.can_manage_workforce_branch(target_organization_id, p_branch_id) then
    raise exception using errcode = '42501', message = 'not authorized for branch';
  end if;

  insert into public.employees (
    organization_id,
    full_name,
    employee_number,
    job_title,
    employment_start_date,
    created_by
  )
  values (
    target_organization_id,
    btrim(p_full_name),
    btrim(p_employee_number),
    nullif(btrim(p_job_title), ''),
    p_employment_start_date,
    (select auth.uid())
  )
  returning id into target_employee_id;

  insert into public.employee_private_details (
    employee_id,
    organization_id,
    email,
    phone
  )
  values (
    target_employee_id,
    target_organization_id,
    lower(btrim(p_email)),
    nullif(btrim(p_phone), '')
  );

  insert into public.employee_branch_assignments (
    organization_id,
    employee_id,
    branch_id,
    assignment_type,
    start_date,
    created_by
  )
  values (
    target_organization_id,
    target_employee_id,
    p_branch_id,
    'PRIMARY',
    p_employment_start_date,
    (select auth.uid())
  );

  return target_employee_id;
end;
$$;

create or replace function public.update_employee_profile(
  p_employee_id uuid,
  p_full_name text,
  p_employee_number text,
  p_email text,
  p_phone text,
  p_job_title text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_organization_id uuid;
begin
  select employee.organization_id
  into target_organization_id
  from public.employees employee
  where employee.id = p_employee_id;

  if target_organization_id is null then
    raise exception using errcode = 'P0002', message = 'employee not found';
  end if;

  if not private.is_organization_owner(target_organization_id)
    and not private.manager_can_manage_employee(target_organization_id, p_employee_id) then
    raise exception using errcode = '42501', message = 'not authorized for employee';
  end if;

  update public.employees
  set full_name = btrim(p_full_name),
      employee_number = btrim(p_employee_number),
      job_title = nullif(btrim(p_job_title), '')
  where id = p_employee_id;

  update public.employee_private_details
  set email = lower(btrim(p_email)),
      phone = nullif(btrim(p_phone), '')
  where employee_id = p_employee_id;
end;
$$;

create or replace function public.set_employee_active(
  p_employee_id uuid,
  p_is_active boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_organization_id uuid;
begin
  select employee.organization_id
  into target_organization_id
  from public.employees employee
  where employee.id = p_employee_id;

  if target_organization_id is null then
    raise exception using errcode = 'P0002', message = 'employee not found';
  end if;

  if not private.is_organization_owner(target_organization_id)
    and not private.manager_can_manage_employee(target_organization_id, p_employee_id) then
    raise exception using errcode = '42501', message = 'not authorized for employee';
  end if;

  update public.employees
  set status = case when p_is_active then 'ACTIVE' else 'INACTIVE' end,
      deactivated_at = case when p_is_active then null else statement_timestamp() end
  where id = p_employee_id;
end;
$$;

create or replace function public.link_employee_invitation(
  p_employee_id uuid,
  p_user_id uuid,
  p_role public.membership_role default 'EMPLOYEE'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_organization_id uuid;
  target_email text;
  target_membership_id uuid;
  invited_email text;
  invited_confirmed_at timestamptz;
begin
  select employee.organization_id, private_details.email
  into target_organization_id, target_email
  from public.employees employee
  join public.employee_private_details private_details
    on private_details.employee_id = employee.id
  where employee.id = p_employee_id
    and employee.membership_id is null;

  if target_organization_id is null then
    raise exception using errcode = 'P0002', message = 'unlinked employee not found';
  end if;

  if not private.is_organization_owner(target_organization_id)
    and not private.manager_can_manage_employee(target_organization_id, p_employee_id) then
    raise exception using errcode = '42501', message = 'not authorized for employee';
  end if;

  if p_role <> 'EMPLOYEE' and not private.is_organization_owner(target_organization_id) then
    raise exception using errcode = '42501', message = 'only owner can invite a manager';
  end if;

  if p_role = 'OWNER' then
    raise exception using errcode = '23514', message = 'owner invitations are not supported';
  end if;

  select lower(auth_user.email), auth_user.email_confirmed_at
  into invited_email, invited_confirmed_at
  from auth.users auth_user
  where auth_user.id = p_user_id;

  if invited_email is distinct from lower(target_email) then
    raise exception using errcode = '23514', message = 'invited user email does not match employee';
  end if;

  insert into public.organization_memberships (
    organization_id,
    user_id,
    role,
    status,
    activated_at
  )
  values (
    target_organization_id,
    p_user_id,
    p_role,
    case
      when invited_confirmed_at is null then 'INVITED'::public.membership_status
      else 'ACTIVE'::public.membership_status
    end,
    invited_confirmed_at
  )
  returning id into target_membership_id;

  update public.employees
  set membership_id = target_membership_id
  where id = p_employee_id;

  return target_membership_id;
end;
$$;

create or replace function private.activate_invited_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.email_confirmed_at is null and new.email_confirmed_at is not null then
    update public.organization_memberships
    set status = 'ACTIVE',
        activated_at = new.email_confirmed_at,
        deactivated_at = null
    where user_id = new.id
      and status = 'INVITED';
  end if;

  return new;
end;
$$;

revoke all on function private.activate_invited_membership() from public;

create trigger auth_user_confirmed_activate_membership
after update of email_confirmed_at on auth.users
for each row execute function private.activate_invited_membership();

create or replace function public.assign_employee_branch(
  p_employee_id uuid,
  p_branch_id uuid,
  p_assignment_type public.branch_assignment_type,
  p_start_date date,
  p_end_date date default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_organization_id uuid;
  target_branch_organization_id uuid;
  target_assignment_id uuid;
begin
  select organization_id into target_organization_id
  from public.employees where id = p_employee_id;

  select organization_id into target_branch_organization_id
  from public.branches where id = p_branch_id and is_active;

  if target_organization_id is null
    or target_branch_organization_id is distinct from target_organization_id then
    raise exception using errcode = 'P0002', message = 'employee or branch not found';
  end if;

  if not private.is_organization_owner(target_organization_id)
    and not (
      private.manager_can_manage_employee(target_organization_id, p_employee_id)
      and private.has_manager_branch_scope(target_organization_id, p_branch_id)
    ) then
    raise exception using errcode = '42501', message = 'not authorized for assignment';
  end if;

  insert into public.employee_branch_assignments (
    organization_id,
    employee_id,
    branch_id,
    assignment_type,
    start_date,
    end_date,
    created_by,
    ended_by
  )
  values (
    target_organization_id,
    p_employee_id,
    p_branch_id,
    p_assignment_type,
    p_start_date,
    p_end_date,
    (select auth.uid()),
    case when p_end_date is null then null else (select auth.uid()) end
  )
  returning id into target_assignment_id;

  return target_assignment_id;
end;
$$;

create or replace function public.transfer_employee_primary_branch(
  p_employee_id uuid,
  p_branch_id uuid,
  p_start_date date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_organization_id uuid;
  target_branch_organization_id uuid;
  target_assignment_id uuid;
begin
  select organization_id into target_organization_id
  from public.employees where id = p_employee_id for update;

  select organization_id into target_branch_organization_id
  from public.branches where id = p_branch_id and is_active;

  if target_organization_id is null
    or target_branch_organization_id is distinct from target_organization_id then
    raise exception using errcode = 'P0002', message = 'employee or branch not found';
  end if;

  if not private.is_organization_owner(target_organization_id)
    and not (
      private.manager_can_manage_employee(target_organization_id, p_employee_id)
      and private.has_manager_branch_scope(target_organization_id, p_branch_id)
    ) then
    raise exception using errcode = '42501', message = 'not authorized for transfer';
  end if;

  if not exists (
    select 1 from public.employee_branch_assignments assignment
    where assignment.employee_id = p_employee_id
      and assignment.assignment_type = 'PRIMARY'
      and assignment.start_date < p_start_date
      and (assignment.end_date is null or assignment.end_date >= p_start_date)
  ) then
    raise exception using errcode = '23514', message = 'transfer requires an earlier primary assignment';
  end if;

  update public.employee_branch_assignments
  set end_date = p_start_date - 1,
      ended_by = (select auth.uid())
  where employee_id = p_employee_id
    and assignment_type = 'PRIMARY'
    and start_date < p_start_date
    and (end_date is null or end_date >= p_start_date);

  insert into public.employee_branch_assignments (
    organization_id,
    employee_id,
    branch_id,
    assignment_type,
    start_date,
    created_by
  )
  values (
    target_organization_id,
    p_employee_id,
    p_branch_id,
    'PRIMARY',
    p_start_date,
    (select auth.uid())
  )
  returning id into target_assignment_id;

  return target_assignment_id;
end;
$$;

create or replace function public.end_employee_branch_assignment(
  p_assignment_id uuid,
  p_end_date date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_organization_id uuid;
  target_employee_id uuid;
  target_branch_id uuid;
  target_start_date date;
  existing_end_date date;
begin
  select organization_id, employee_id, branch_id, start_date, end_date
  into target_organization_id, target_employee_id, target_branch_id, target_start_date, existing_end_date
  from public.employee_branch_assignments
  where id = p_assignment_id;

  if target_organization_id is null then
    raise exception using errcode = 'P0002', message = 'assignment not found';
  end if;

  if existing_end_date is not null or p_end_date < target_start_date then
    raise exception using errcode = '23514', message = 'invalid assignment end date';
  end if;

  if not private.is_organization_owner(target_organization_id)
    and not (
      private.manager_can_manage_employee(target_organization_id, target_employee_id)
      and private.has_manager_branch_scope(target_organization_id, target_branch_id)
    ) then
    raise exception using errcode = '42501', message = 'not authorized for assignment';
  end if;

  update public.employee_branch_assignments
  set end_date = p_end_date,
      ended_by = (select auth.uid())
  where id = p_assignment_id;
end;
$$;

revoke all on function public.create_employee(uuid, text, text, text, text, text, date) from public;
revoke all on function public.update_employee_profile(uuid, text, text, text, text, text) from public;
revoke all on function public.set_employee_active(uuid, boolean) from public;
revoke all on function public.link_employee_invitation(uuid, uuid, public.membership_role) from public;
revoke all on function public.assign_employee_branch(uuid, uuid, public.branch_assignment_type, date, date) from public;
revoke all on function public.transfer_employee_primary_branch(uuid, uuid, date) from public;
revoke all on function public.end_employee_branch_assignment(uuid, date) from public;

grant execute on function public.create_employee(uuid, text, text, text, text, text, date) to authenticated;
grant execute on function public.update_employee_profile(uuid, text, text, text, text, text) to authenticated;
grant execute on function public.set_employee_active(uuid, boolean) to authenticated;
grant execute on function public.link_employee_invitation(uuid, uuid, public.membership_role) to authenticated;
grant execute on function public.assign_employee_branch(uuid, uuid, public.branch_assignment_type, date, date) to authenticated;
grant execute on function public.transfer_employee_primary_branch(uuid, uuid, date) to authenticated;
grant execute on function public.end_employee_branch_assignment(uuid, date) to authenticated;
