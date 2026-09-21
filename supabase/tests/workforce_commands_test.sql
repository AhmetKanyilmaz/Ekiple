begin;

create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at)
values
  ('e0000000-0000-4000-8000-000000000001', 'owner-e@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('e0000000-0000-4000-8000-000000000002', 'manager-e@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('e0000000-0000-4000-8000-000000000003', 'invite-e@test.invalid', '{}'::jsonb, null),
  ('e0000000-0000-4000-8000-000000000004', 'wrong-e@test.invalid', '{}'::jsonb, null);

insert into public.organizations (id, name, created_by)
values (
  'ee000000-0000-4000-8000-000000000001',
  'Organization E',
  'e0000000-0000-4000-8000-000000000001'
);

insert into public.organization_memberships (
  id,
  organization_id,
  user_id,
  role,
  status,
  activated_at
)
values
  (
    'e1000000-0000-4000-8000-000000000001',
    'ee000000-0000-4000-8000-000000000001',
    'e0000000-0000-4000-8000-000000000001',
    'OWNER',
    'ACTIVE',
    statement_timestamp()
  ),
  (
    'e1000000-0000-4000-8000-000000000002',
    'ee000000-0000-4000-8000-000000000001',
    'e0000000-0000-4000-8000-000000000002',
    'MANAGER',
    'ACTIVE',
    statement_timestamp()
  );

insert into public.branches (id, organization_id, name, created_by)
values
  (
    'e2000000-0000-4000-8000-000000000001',
    'ee000000-0000-4000-8000-000000000001',
    'E Merkez',
    'e0000000-0000-4000-8000-000000000001'
  ),
  (
    'e2000000-0000-4000-8000-000000000002',
    'ee000000-0000-4000-8000-000000000001',
    'E Destek',
    'e0000000-0000-4000-8000-000000000001'
  );

insert into public.manager_branch_assignments (
  organization_id,
  manager_membership_id,
  branch_id,
  start_date,
  created_by
)
values (
  'ee000000-0000-4000-8000-000000000001',
  'e1000000-0000-4000-8000-000000000002',
  'e2000000-0000-4000-8000-000000000001',
  '2026-01-01',
  'e0000000-0000-4000-8000-000000000001'
);

set local role authenticated;
set local request.jwt.claim.sub = 'e0000000-0000-4000-8000-000000000001';

select lives_ok(
  $$select public.create_employee(
    'e2000000-0000-4000-8000-000000000001',
    'Invite Employee',
    'E-001',
    'invite-e@test.invalid',
    '+900000000001',
    'Uzman',
    '2026-01-01'
  )$$,
  'owner can create an employee in an active branch'
);

select is(
  (select count(*) from public.employees where employee_number = 'E-001'),
  1::bigint,
  'employee creation is persisted'
);

select is(
  (
    select assignment_type::text
    from public.employee_branch_assignments assignment
    join public.employees employee on employee.id = assignment.employee_id
    where employee.employee_number = 'E-001'
  ),
  'PRIMARY',
  'employee creation includes a primary branch assignment'
);

select throws_ok(
  $$select public.create_employee(
    'e2000000-0000-4000-8000-000000000001',
    'Duplicate Employee',
    'E-001',
    'duplicate-e@test.invalid',
    null,
    null,
    '2026-01-01'
  )$$,
  '23505',
  null,
  'employee number is unique inside the organization'
);

set local request.jwt.claim.sub = 'e0000000-0000-4000-8000-000000000002';

select lives_ok(
  $$select public.create_employee(
    'e2000000-0000-4000-8000-000000000001',
    'Manager Employee',
    'E-002',
    'manager-created-e@test.invalid',
    null,
    null,
    '2026-02-01'
  )$$,
  'manager can create an employee in an assigned branch'
);

select throws_ok(
  $$select public.create_employee(
    'e2000000-0000-4000-8000-000000000002',
    'Unauthorized Employee',
    'E-003',
    'unauthorized-e@test.invalid',
    null,
    null,
    '2026-02-01'
  )$$,
  '42501',
  null,
  'manager cannot create an employee in another branch'
);

select throws_ok(
  $$select public.set_employee_active(
    (select id from public.employees where employee_number = 'E-001'),
    false
  )$$,
  '42501',
  null,
  'manager cannot change organization-wide employee status'
);

select throws_ok(
  $$select public.link_employee_invitation(
    (select id from public.employees where employee_number = 'E-001'),
    'e0000000-0000-4000-8000-000000000004',
    'EMPLOYEE'
  )$$,
  '23514',
  null,
  'invitation user email must match employee email'
);

select throws_ok(
  $$select public.link_employee_invitation(
    (select id from public.employees where employee_number = 'E-001'),
    'e0000000-0000-4000-8000-000000000003',
    'MANAGER'
  )$$,
  '42501',
  null,
  'manager cannot promote an invited employee to manager'
);

set local request.jwt.claim.sub = 'e0000000-0000-4000-8000-000000000001';

select lives_ok(
  $$select public.link_employee_invitation(
    (select id from public.employees where employee_number = 'E-001'),
    'e0000000-0000-4000-8000-000000000003',
    'MANAGER'
  )$$,
  'owner can link an invited manager account'
);

select is(
  (
    select status::text
    from public.organization_memberships
    where user_id = 'e0000000-0000-4000-8000-000000000003'
  ),
  'INVITED',
  'unconfirmed invitation remains pending'
);

reset role;

update auth.users
set email_confirmed_at = statement_timestamp()
where id = 'e0000000-0000-4000-8000-000000000003';

select is(
  (
    select status::text
    from public.organization_memberships
    where user_id = 'e0000000-0000-4000-8000-000000000003'
  ),
  'ACTIVE',
  'email confirmation activates an invited membership'
);

set local role authenticated;
set local request.jwt.claim.sub = 'e0000000-0000-4000-8000-000000000001';

select lives_ok(
  $$select public.assign_employee_branch(
    (select id from public.employees where employee_number = 'E-001'),
    'e2000000-0000-4000-8000-000000000002',
    'SUPPORT',
    '2026-09-01',
    '2026-09-15'
  )$$,
  'owner can add a temporary support assignment'
);

select lives_ok(
  $$select public.transfer_employee_primary_branch(
    (select id from public.employees where employee_number = 'E-001'),
    'e2000000-0000-4000-8000-000000000002',
    '2026-10-01'
  )$$,
  'owner can transfer primary branch without rewriting history'
);

select results_eq(
  $$select branch_id, start_date, end_date
    from public.employee_branch_assignments
    where employee_id = (select id from public.employees where employee_number = 'E-001')
      and assignment_type = 'PRIMARY'
    order by start_date$$,
  $$values
    ('e2000000-0000-4000-8000-000000000001'::uuid, '2026-01-01'::date, '2026-09-30'::date),
    ('e2000000-0000-4000-8000-000000000002'::uuid, '2026-10-01'::date, null::date)$$,
  'transfer keeps the old primary period and creates a new period'
);

reset role;

select throws_ok(
  $$update public.employee_branch_assignments
    set branch_id = 'e2000000-0000-4000-8000-000000000002'
    where employee_id = (select id from public.employees where employee_number = 'E-001')
      and assignment_type = 'PRIMARY'
      and start_date = '2026-01-01'$$,
  '23514',
  null,
  'historical assignment identity fields are immutable'
);

select is(
  (
    select count(*)
    from public.audit_logs
    where before_state::text ilike '%invite-e@test.invalid%'
       or after_state::text ilike '%invite-e@test.invalid%'
  ),
  0::bigint,
  'invitation email is not copied into audit states'
);

select * from finish();
rollback;
