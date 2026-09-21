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

  if not private.is_organization_owner(target_organization_id) then
    raise exception using
      errcode = '42501',
      message = 'owner required for employee status';
  end if;

  update public.employees
  set status = case when p_is_active then 'ACTIVE' else 'INACTIVE' end,
      deactivated_at = case
        when p_is_active then null
        else statement_timestamp()
      end
  where id = p_employee_id;
end;
$$;

revoke all on function public.set_employee_active(uuid, boolean) from public;
grant execute on function public.set_employee_active(uuid, boolean) to authenticated;
