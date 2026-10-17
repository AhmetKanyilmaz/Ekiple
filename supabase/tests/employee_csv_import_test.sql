begin;

create extension if not exists pgtap with schema extensions;
select plan(38);

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('e1000000-0000-4000-8000-000000000001', 'owner-import@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('e1000000-0000-4000-8000-000000000002', 'manager-import@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('e1000000-0000-4000-8000-000000000003', 'other-manager-import@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('e1000000-0000-4000-8000-000000000004', 'employee-import@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('e1000000-0000-4000-8000-000000000005', 'other-owner-import@test.invalid', '{}'::jsonb, statement_timestamp());

insert into public.organizations (id, name, created_by) values
  ('e2000000-0000-4000-8000-000000000001', 'Import Org', 'e1000000-0000-4000-8000-000000000001'),
  ('e2000000-0000-4000-8000-000000000002', 'Other Import Org', 'e1000000-0000-4000-8000-000000000005');

insert into public.organization_memberships (id, organization_id, user_id, role, status, activated_at) values
  ('e3000000-0000-4000-8000-000000000001', 'e2000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000001', 'OWNER', 'ACTIVE', statement_timestamp()),
  ('e3000000-0000-4000-8000-000000000002', 'e2000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000002', 'MANAGER', 'ACTIVE', statement_timestamp()),
  ('e3000000-0000-4000-8000-000000000003', 'e2000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000003', 'MANAGER', 'ACTIVE', statement_timestamp()),
  ('e3000000-0000-4000-8000-000000000004', 'e2000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000004', 'EMPLOYEE', 'ACTIVE', statement_timestamp()),
  ('e3000000-0000-4000-8000-000000000005', 'e2000000-0000-4000-8000-000000000002', 'e1000000-0000-4000-8000-000000000005', 'OWNER', 'ACTIVE', statement_timestamp());

insert into public.branches (id, organization_id, name, is_active, deactivated_at, created_by) values
  ('e4000000-0000-4000-8000-000000000001', 'e2000000-0000-4000-8000-000000000001', 'Merkez', true, null, 'e1000000-0000-4000-8000-000000000001'),
  ('e4000000-0000-4000-8000-000000000002', 'e2000000-0000-4000-8000-000000000001', 'Diğer Şube', true, null, 'e1000000-0000-4000-8000-000000000001'),
  ('e4000000-0000-4000-8000-000000000003', 'e2000000-0000-4000-8000-000000000001', 'Kapalı Şube', false, statement_timestamp(), 'e1000000-0000-4000-8000-000000000001'),
  ('e4000000-0000-4000-8000-000000000004', 'e2000000-0000-4000-8000-000000000001', 'Arşiv', false, statement_timestamp(), 'e1000000-0000-4000-8000-000000000001'),
  ('e4000000-0000-4000-8000-000000000005', 'e2000000-0000-4000-8000-000000000001', 'ARŞİV', false, statement_timestamp(), 'e1000000-0000-4000-8000-000000000001'),
  ('e4000000-0000-4000-8000-000000000007', 'e2000000-0000-4000-8000-000000000001', 'IŞIK', true, null, 'e1000000-0000-4000-8000-000000000001'),
  ('e4000000-0000-4000-8000-000000000006', 'e2000000-0000-4000-8000-000000000002', 'Yalnız Diğer Tenant', true, null, 'e1000000-0000-4000-8000-000000000005');

insert into public.manager_branch_assignments (
  organization_id, manager_membership_id, branch_id, start_date, created_by
) values (
  'e2000000-0000-4000-8000-000000000001', 'e3000000-0000-4000-8000-000000000002',
  'e4000000-0000-4000-8000-000000000001', current_date - 1,
  'e1000000-0000-4000-8000-000000000001'
);

insert into public.employees (
  id, organization_id, full_name, employee_number, employment_start_date, created_by
) values (
  'e5000000-0000-4000-8000-000000000001', 'e2000000-0000-4000-8000-000000000001',
  'Existing Employee', 'EXISTING-1', '2025-01-01', 'e1000000-0000-4000-8000-000000000001'
);
insert into public.employee_private_details (employee_id, organization_id, email)
values (
  'e5000000-0000-4000-8000-000000000001',
  'e2000000-0000-4000-8000-000000000001', 'existing@example.com'
);

select has_table('public', 'employee_import_batches', 'import batches table exists');
select has_table('public', 'employee_import_rows', 'import rows table exists');
select has_function('public', 'commit_employee_import', array['text', 'jsonb'], 'atomic import RPC exists');
select has_function('public', 'preview_employee_import', array['jsonb'], 'tenant-wide preview validation RPC exists');

set local role authenticated;
set local request.jwt.claim.sub = 'e1000000-0000-4000-8000-000000000001';
select is(
  public.preview_employee_import('[{"rowNumber":2,"employeeNumber":"LIGHT-1","fullName":"Işık Testi","email":null,"jobTitle":null,"branchName":"ışık","assignmentType":"PRIMARY","assignmentStartDate":"2026-01-01"}]'::jsonb),
  '[]'::jsonb,
  'preview and commit share Turkish dotless-I branch normalization'
);
select is((select count(*) from public.employees), 1::bigint, 'preview does not write employee rows');
reset role;
insert into public.employees (
  organization_id, full_name, employee_number, employment_start_date, created_by
)
select
  'e2000000-0000-4000-8000-000000000001',
  'Pagination Fixture ' || fixture_number,
  'LIMIT-DUP-' || fixture_number,
  '2025-01-01',
  'e1000000-0000-4000-8000-000000000001'
from generate_series(1, 1001) fixture_number;
set local role authenticated;
set local request.jwt.claim.sub = 'e1000000-0000-4000-8000-000000000001';
select ok(
  public.preview_employee_import('[{"rowNumber":2,"employeeNumber":"limit-dup-1001","fullName":"Beyond API Limit","email":null,"jobTitle":null,"branchName":"Merkez","assignmentType":"PRIMARY","assignmentStartDate":"2026-01-01"}]'::jsonb)
    @> '[{"rowNumber":2,"field":"employee_number","code":"EMPLOYEE_NUMBER_EXISTS"}]'::jsonb,
  'preview detects duplicates beyond the REST API row limit'
);

reset role;
set local role authenticated;
set local request.jwt.claim.sub = 'e1000000-0000-4000-8000-000000000002';
select ok(
  public.preview_employee_import('[{"rowNumber":2,"employeeNumber":"existing-1","fullName":"Duplicate Test","email":"EXISTING@example.com","jobTitle":null,"branchName":"Merkez","assignmentType":"PRIMARY","assignmentStartDate":"2026-01-01"}]'::jsonb)
    @> '[{"rowNumber":2,"field":"employee_number","code":"EMPLOYEE_NUMBER_EXISTS"},{"rowNumber":2,"field":"email","code":"EMAIL_EXISTS"}]'::jsonb,
  'manager preview detects organization-wide duplicates hidden by row-level security'
);
select ok(
  public.preview_employee_import('[{"rowNumber":2,"employeeNumber":"MGR-FORBIDDEN-PREVIEW","fullName":"Scope Test","email":null,"jobTitle":null,"branchName":"Diğer Şube","assignmentType":"PRIMARY","assignmentStartDate":"2026-01-01"}]'::jsonb)
    @> '[{"rowNumber":2,"field":"branch_name","code":"BRANCH_FORBIDDEN"}]'::jsonb,
  'manager preview reports an unauthorized organization branch'
);

reset role;
set local role authenticated;
set local request.jwt.claim.sub = 'e1000000-0000-4000-8000-000000000004';
select throws_ok(
  $$select public.preview_employee_import('[{"rowNumber":2,"employeeNumber":"EMP-PREVIEW","fullName":"Employee Caller","email":null,"jobTitle":null,"branchName":"Merkez","assignmentType":"PRIMARY","assignmentStartDate":"2026-01-01"}]'::jsonb)$$,
  '42501', null, 'employee role cannot preview imports'
);

reset role;
set local role authenticated;
set local request.jwt.claim.sub = 'e1000000-0000-4000-8000-000000000001';
select lives_ok(
  $$select set_config('app.owner_import_batch', public.commit_employee_import(
    repeat('a', 64),
    '[{"rowNumber":2,"employeeNumber":"IMP-001","fullName":"Ayşe İpek","email":"AYSE@EXAMPLE.COM","jobTitle":"Usta","branchName":"merkez","assignmentType":"PRIMARY","assignmentStartDate":"2024-01-15"}]'::jsonb
  )::text, true)$$,
  'owner can atomically import a normalized row'
);
select is((select count(*) from public.employees where employee_number = 'IMP-001'), 1::bigint, 'employee is created once');
select is((select email from public.employee_private_details where email = 'ayse@example.com'), 'ayse@example.com', 'email is normalized and stored privately');
select is(
  (select assignment_type::text || ':' || start_date::text from public.employee_branch_assignments assignment join public.employees employee on employee.id = assignment.employee_id where employee.employee_number = 'IMP-001'),
  'PRIMARY:2024-01-15', 'historical assignment is created'
);
select is((select count(*) from public.employee_import_rows where batch_id = current_setting('app.owner_import_batch')::uuid), 1::bigint, 'normalized row outcome is stored');
select is((select count(*) from public.audit_logs where resource_type = 'employee_import_batches' and resource_id = current_setting('app.owner_import_batch')::uuid), 1::bigint, 'import commit is audited');
select is(
  public.commit_employee_import(
    repeat('a', 64),
    '[{"rowNumber":2,"employeeNumber":"IMP-001","fullName":"Ayşe İpek","email":"ayse@example.com","jobTitle":"Usta","branchName":"Merkez","assignmentType":"PRIMARY","assignmentStartDate":"2024-01-15"}]'::jsonb
  ),
  current_setting('app.owner_import_batch')::uuid,
  'same content hash retry returns the existing batch'
);
select is((select count(*) from public.employees where employee_number = 'IMP-001'), 1::bigint, 'idempotent retry does not duplicate employees');
select lives_ok(
  $$select public.commit_employee_import(
    repeat('d', 64),
    '[{"rowNumber":2,"employeeNumber":"IMP-002","fullName":"Mehmet Usta","email":null,"jobTitle":null,"branchName":"Merkez","assignmentType":"SUPPORT","assignmentStartDate":"2025-02-01"}]'::jsonb
  )$$,
  'blank optional contact data can be imported'
);
select is((select count(*) from public.employee_private_details details join public.employees employee on employee.id = details.employee_id where employee.employee_number = 'IMP-002'), 0::bigint, 'blank email does not create a private detail row');

reset role;
set local role authenticated;
set local request.jwt.claim.sub = 'e1000000-0000-4000-8000-000000000002';
select lives_ok(
  $$select public.commit_employee_import(
    repeat('b', 64),
    '[{"rowNumber":2,"employeeNumber":"MGR-001","fullName":"Manager Import","email":null,"jobTitle":null,"branchName":"Merkez","assignmentType":"PRIMARY","assignmentStartDate":"2026-01-01"}]'::jsonb
  )$$,
  'manager can import into a currently assigned branch'
);
select is((select count(*) from public.employees where employee_number = 'MGR-001'), 1::bigint, 'manager import creates the employee');
select throws_ok(
  $$select public.commit_employee_import(
    repeat('c', 64),
    '[{"rowNumber":2,"employeeNumber":"MGR-PARTIAL-1","fullName":"Allowed First","email":null,"jobTitle":null,"branchName":"Merkez","assignmentType":"PRIMARY","assignmentStartDate":"2026-01-01"},{"rowNumber":3,"employeeNumber":"MGR-PARTIAL-2","fullName":"Forbidden Second","email":null,"jobTitle":null,"branchName":"Diğer Şube","assignmentType":"PRIMARY","assignmentStartDate":"2026-01-01"}]'::jsonb
  )$$,
  '42501', null, 'unauthorized branch rejects the manager batch'
);
select is((select count(*) from public.employees where employee_number like 'MGR-PARTIAL-%'), 0::bigint, 'invalid manager batch leaves no partial employees');

reset role;
set local role authenticated;
set local request.jwt.claim.sub = 'e1000000-0000-4000-8000-000000000001';
select throws_ok(
  $$select public.commit_employee_import(repeat('e', 64), '[{"rowNumber":2,"employeeNumber":"BAD-1","fullName":"Cross Tenant","email":null,"jobTitle":null,"branchName":"Yalnız Diğer Tenant","assignmentType":"PRIMARY","assignmentStartDate":"2026-01-01"}]'::jsonb)$$,
  'P0002', null, 'cross-tenant branch name is indistinguishable from missing'
);
select throws_ok(
  $$select public.commit_employee_import(repeat('f', 64), '[{"rowNumber":2,"employeeNumber":"BAD-2","fullName":"Inactive Branch","email":null,"jobTitle":null,"branchName":"Kapalı Şube","assignmentType":"PRIMARY","assignmentStartDate":"2026-01-01"}]'::jsonb)$$,
  'P0001', 'IMPORT_BRANCH_INACTIVE:2', 'inactive branch is a row error'
);
select throws_ok(
  $$select public.commit_employee_import(repeat('1', 64), '[{"rowNumber":2,"employeeNumber":"BAD-3","fullName":"Ambiguous Branch","email":null,"jobTitle":null,"branchName":"arşiv","assignmentType":"PRIMARY","assignmentStartDate":"2026-01-01"}]'::jsonb)$$,
  'P0001', 'IMPORT_BRANCH_AMBIGUOUS:2', 'ambiguous branch is a row error'
);
select throws_ok(
  $$select public.commit_employee_import(repeat('2', 64), '[{"rowNumber":2,"employeeNumber":"existing-1","fullName":"Duplicate Number","email":null,"jobTitle":null,"branchName":"Merkez","assignmentType":"PRIMARY","assignmentStartDate":"2026-01-01"}]'::jsonb)$$,
  '23505', 'IMPORT_EMPLOYEE_NUMBER_EXISTS:2', 'database employee number duplicate blocks commit'
);
select throws_ok(
  $$select public.commit_employee_import(repeat('3', 64), '[{"rowNumber":2,"employeeNumber":"NEW-EMAIL-DUP","fullName":"Duplicate Email","email":"EXISTING@example.com","jobTitle":null,"branchName":"Merkez","assignmentType":"PRIMARY","assignmentStartDate":"2026-01-01"}]'::jsonb)$$,
  '23505', 'IMPORT_EMAIL_EXISTS:2', 'database email duplicate blocks commit'
);
select throws_ok(
  $$select public.commit_employee_import(repeat('4', 64), '[{"rowNumber":2,"employeeNumber":"FILE-DUP","fullName":"First","email":null,"jobTitle":null,"branchName":"Merkez","assignmentType":"PRIMARY","assignmentStartDate":"2026-01-01"},{"rowNumber":3,"employeeNumber":"file-dup","fullName":"Second","email":null,"jobTitle":null,"branchName":"Merkez","assignmentType":"PRIMARY","assignmentStartDate":"2026-02-01"}]'::jsonb)$$,
  '23505', 'IMPORT_DUPLICATE_EMPLOYEE_NUMBER:3', 'duplicate input prevents overlapping primary assignment creation'
);

reset role;
set local role authenticated;
set local request.jwt.claim.sub = 'e1000000-0000-4000-8000-000000000004';
select throws_ok(
  $$select public.commit_employee_import(repeat('5', 64), '[{"rowNumber":2,"employeeNumber":"EMP-BAD","fullName":"Employee Caller","email":null,"jobTitle":null,"branchName":"Merkez","assignmentType":"PRIMARY","assignmentStartDate":"2026-01-01"}]'::jsonb)$$,
  '42501', null, 'employee role cannot import'
);

reset role;
select throws_ok($$update public.employee_import_batches set total_rows = 99$$, 'P0001', null, 'batch history cannot be updated');
select throws_ok($$delete from public.employee_import_batches$$, 'P0001', null, 'batch history cannot be deleted');
select throws_ok($$update public.employee_import_rows set employee_number = 'changed'$$, 'P0001', null, 'row history cannot be updated');
select throws_ok($$delete from public.employee_import_rows$$, 'P0001', null, 'row history cannot be deleted');
select hasnt_column('public', 'employee_import_batches', 'raw_csv', 'raw CSV is never stored');

set local role authenticated;
set local request.jwt.claim.sub = 'e1000000-0000-4000-8000-000000000002';
select ok((select count(*) from public.employee_import_rows) > 0, 'scoped manager can read import outcomes for assigned branches');

reset role;
set local role authenticated;
set local request.jwt.claim.sub = 'e1000000-0000-4000-8000-000000000003';
select is((select count(*) from public.employee_import_rows), 0::bigint, 'unscoped manager cannot read import outcomes');

select * from finish();
rollback;
