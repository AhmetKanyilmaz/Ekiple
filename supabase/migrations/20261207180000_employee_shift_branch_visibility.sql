-- Employees may read a branch referenced by their own shift, including future
-- support shifts. Other branches remain subject to the existing policies.
create policy branches_select_own_shift
on public.branches
for select
to authenticated
using (
  exists (
    select 1
    from public.shift_assignments shift
    where shift.organization_id = branches.organization_id
      and shift.branch_id = branches.id
      and (select private.is_employee_self(shift.employee_id))
  )
);
