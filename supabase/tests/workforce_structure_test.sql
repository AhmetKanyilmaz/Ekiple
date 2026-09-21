begin;

create extension if not exists pgtap with schema extensions;

select plan(20);

select has_table('public', 'branches', 'branches table exists');
select has_table('public', 'employees', 'employees table exists');
select has_table(
  'public',
  'employee_branch_assignments',
  'employee branch assignments table exists'
);
select has_table(
  'public',
  'manager_branch_assignments',
  'manager branch assignments table exists'
);

insert into auth.users (id, email, raw_user_meta_data)
values
  ('c0000000-0000-4000-8000-000000000001', 'owner-c@test.invalid', '{}'::jsonb),
  ('c0000000-0000-4000-8000-000000000002', 'manager-c@test.invalid', '{}'::jsonb),
  ('c0000000-0000-4000-8000-000000000003', 'employee-c1@test.invalid', '{}'::jsonb),
  ('c0000000-0000-4000-8000-000000000004', 'employee-c2@test.invalid', '{}'::jsonb),
  ('d0000000-0000-4000-8000-000000000001', 'owner-d@test.invalid', '{}'::jsonb);

insert into public.organizations (id, name, created_by)
values
  (
    'cc000000-0000-4000-8000-000000000001',
    'Organization C',
    'c0000000-0000-4000-8000-000000000001'
  ),
  (
    'dd000000-0000-4000-8000-000000000001',
    'Organization D',
    'd0000000-0000-4000-8000-000000000001'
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
    'c1000000-0000-4000-8000-000000000001',
    'cc000000-0000-4000-8000-000000000001',
    'c0000000-0000-4000-8000-000000000001',
    'OWNER',
    'ACTIVE',
    statement_timestamp()
  ),
  (
    'c1000000-0000-4000-8000-000000000002',
    'cc000000-0000-4000-8000-000000000001',
    'c0000000-0000-4000-8000-000000000002',
    'MANAGER',
    'ACTIVE',
    statement_timestamp()
  ),
  (
    'c1000000-0000-4000-8000-000000000003',
    'cc000000-0000-4000-8000-000000000001',
    'c0000000-0000-4000-8000-000000000003',
    'EMPLOYEE',
    'ACTIVE',
    statement_timestamp()
  ),
  (
    'c1000000-0000-4000-8000-000000000004',
    'cc000000-0000-4000-8000-000000000001',
    'c0000000-0000-4000-8000-000000000004',
    'EMPLOYEE',
    'ACTIVE',
    statement_timestamp()
  ),
  (
    'd1000000-0000-4000-8000-000000000001',
    'dd000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000001',
    'OWNER',
    'ACTIVE',
    statement_timestamp()
  );

insert into public.branches (id, organization_id, name, created_by)
values
  (
    'c2000000-0000-4000-8000-000000000001',
    'cc000000-0000-4000-8000-000000000001',
    'C Merkez',
    'c0000000-0000-4000-8000-000000000001'
  ),
  (
    'c2000000-0000-4000-8000-000000000002',
    'cc000000-0000-4000-8000-000000000001',
    'C Destek',
    'c0000000-0000-4000-8000-000000000001'
  ),
  (
    'd2000000-0000-4000-8000-000000000001',
    'dd000000-0000-4000-8000-000000000001',
    'D Merkez',
    'd0000000-0000-4000-8000-000000000001'
  );

insert into public.employees (
  id,
  organization_id,
  membership_id,
  full_name,
  employee_number,
  employment_start_date,
  status,
  deactivated_at,
  created_by
)
values
  (
    'c3000000-0000-4000-8000-000000000001',
    'cc000000-0000-4000-8000-000000000001',
    'c1000000-0000-4000-8000-000000000003',
    'Primary Employee',
    'C-001',
    '2026-01-01',
    'ACTIVE',
    null,
    'c0000000-0000-4000-8000-000000000001'
  ),
  (
    'c3000000-0000-4000-8000-000000000002',
    'cc000000-0000-4000-8000-000000000001',
    'c1000000-0000-4000-8000-000000000004',
    'Support Employee',
    'C-002',
    '2026-01-01',
    'INACTIVE',
    statement_timestamp(),
    'c0000000-0000-4000-8000-000000000001'
  );

insert into public.employee_private_details (
  employee_id,
  organization_id,
  email,
  phone
)
values
  (
    'c3000000-0000-4000-8000-000000000001',
    'cc000000-0000-4000-8000-000000000001',
    'employee-c1@test.invalid',
    '+900000000001'
  ),
  (
    'c3000000-0000-4000-8000-000000000002',
    'cc000000-0000-4000-8000-000000000001',
    'employee-c2@test.invalid',
    '+900000000002'
  );

insert into public.employee_branch_assignments (
  id,
  organization_id,
  employee_id,
  branch_id,
  assignment_type,
  start_date,
  created_by
)
values
  (
    'c4000000-0000-4000-8000-000000000001',
    'cc000000-0000-4000-8000-000000000001',
    'c3000000-0000-4000-8000-000000000001',
    'c2000000-0000-4000-8000-000000000001',
    'PRIMARY',
    '2026-01-01',
    'c0000000-0000-4000-8000-000000000001'
  ),
  (
    'c4000000-0000-4000-8000-000000000002',
    'cc000000-0000-4000-8000-000000000001',
    'c3000000-0000-4000-8000-000000000002',
    'c2000000-0000-4000-8000-000000000002',
    'PRIMARY',
    '2026-01-01',
    'c0000000-0000-4000-8000-000000000001'
  ),
  (
    'c4000000-0000-4000-8000-000000000003',
    'cc000000-0000-4000-8000-000000000001',
    'c3000000-0000-4000-8000-000000000002',
    'c2000000-0000-4000-8000-000000000001',
    'SUPPORT',
    '2026-01-01',
    'c0000000-0000-4000-8000-000000000001'
  );

insert into public.manager_branch_assignments (
  id,
  organization_id,
  manager_membership_id,
  branch_id,
  start_date,
  created_by
)
values (
  'c5000000-0000-4000-8000-000000000001',
  'cc000000-0000-4000-8000-000000000001',
  'c1000000-0000-4000-8000-000000000002',
  'c2000000-0000-4000-8000-000000000001',
  '2026-01-01',
  'c0000000-0000-4000-8000-000000000001'
);

set local role authenticated;
set local request.jwt.claim.sub = 'c0000000-0000-4000-8000-000000000002';

select results_eq(
  $$select name from public.branches order by name$$,
  $$values ('C Merkez'::text)$$,
  'manager sees only an assigned branch'
);

select is(
  (select count(*) from public.employees),
  2::bigint,
  'manager sees employees with primary or support assignment in scope'
);

select results_eq(
  $$select email from public.employee_private_details order by email$$,
  $$values ('employee-c1@test.invalid'::text)$$,
  'manager sees private details only for primary-branch employees'
);

select is(
  (
    select count(*)
    from public.branches
    where organization_id = 'dd000000-0000-4000-8000-000000000001'
  ),
  0::bigint,
  'manager cannot read another tenant branch'
);

set local request.jwt.claim.sub = 'c0000000-0000-4000-8000-000000000003';

select results_eq(
  $$select name from public.branches$$,
  $$values ('C Merkez'::text)$$,
  'employee sees an assigned branch'
);

select results_eq(
  $$select employee_number from public.employees$$,
  $$values ('C-001'::text)$$,
  'employee sees only their own employee record'
);

set local request.jwt.claim.sub = 'c0000000-0000-4000-8000-000000000004';

select results_eq(
  $$select employee_number from public.employees$$,
  $$values ('C-002'::text)$$,
  'inactive employee record remains readable while membership is active'
);

reset role;

select throws_ok(
  $$insert into public.employee_branch_assignments (
      organization_id,
      employee_id,
      branch_id,
      assignment_type,
      start_date,
      created_by
    ) values (
      'cc000000-0000-4000-8000-000000000001',
      'c3000000-0000-4000-8000-000000000001',
      'c2000000-0000-4000-8000-000000000002',
      'PRIMARY',
      '2026-09-01',
      'c0000000-0000-4000-8000-000000000001'
    )$$,
  '23P01',
  null,
  'overlapping primary assignments are rejected'
);

select throws_ok(
  $$insert into public.employee_branch_assignments (
      organization_id,
      employee_id,
      branch_id,
      assignment_type,
      start_date,
      created_by
    ) values (
      'dd000000-0000-4000-8000-000000000001',
      'c3000000-0000-4000-8000-000000000001',
      'd2000000-0000-4000-8000-000000000001',
      'SUPPORT',
      '2026-09-01',
      'c0000000-0000-4000-8000-000000000001'
    )$$,
  '23503',
  null,
  'cross-tenant employee assignment is rejected'
);

select throws_ok(
  $$delete from public.employee_branch_assignments
    where id = 'c4000000-0000-4000-8000-000000000001'$$,
  'P0001',
  null,
  'historical employee assignments cannot be deleted'
);

set local request.jwt.claim.sub = 'c0000000-0000-4000-8000-000000000002';

select throws_ok(
  $$insert into public.manager_branch_assignments (
      organization_id,
      manager_membership_id,
      branch_id,
      start_date,
      created_by
    ) values (
      'cc000000-0000-4000-8000-000000000001',
      'c1000000-0000-4000-8000-000000000002',
      'c2000000-0000-4000-8000-000000000002',
      '2026-09-01',
      'c0000000-0000-4000-8000-000000000002'
    )$$,
  '42501',
  null,
  'manager cannot assign branch access to self'
);

reset request.jwt.claim.sub;

update public.organization_memberships
set role = 'EMPLOYEE'
where id = 'c1000000-0000-4000-8000-000000000002';

set local role authenticated;
set local request.jwt.claim.sub = 'c0000000-0000-4000-8000-000000000002';

select is(
  (select count(*) from public.branches),
  0::bigint,
  'manager role removal revokes branch access immediately'
);

reset role;

select throws_ok(
  $$update public.manager_branch_assignments
    set start_date = '2026-02-01'
    where id = 'c5000000-0000-4000-8000-000000000001'$$,
  '23514',
  null,
  'assignment cannot be retargeted after manager role ends'
);

select lives_ok(
  $$update public.manager_branch_assignments
    set end_date = '2026-09-20',
        ended_by = 'c0000000-0000-4000-8000-000000000001'
    where id = 'c5000000-0000-4000-8000-000000000001'$$,
  'historical manager assignment can be ended without deletion'
);

select is(
  (
    select count(*)
    from public.audit_logs
    where resource_type in (
      'branches',
      'employees',
      'employee_branch_assignments',
      'manager_branch_assignments'
    )
  ) > 0,
  true,
  'workforce structure changes produce audit records'
);

select is(
  (
    select count(*)
    from public.audit_logs
    where before_state::text ilike '%employee-c1@test.invalid%'
       or after_state::text ilike '%employee-c1@test.invalid%'
  ),
  0::bigint,
  'private email is not copied into audit state'
);

select * from finish();
rollback;
