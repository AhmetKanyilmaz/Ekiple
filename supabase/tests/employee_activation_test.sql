begin;

create extension if not exists pgtap with schema extensions;
select plan(19);

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at)
values
  ('a1000000-0000-4000-8000-000000000001', 'owner-activation@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('a1000000-0000-4000-8000-000000000002', 'manager-activation@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('a1000000-0000-4000-8000-000000000003', 'employee-activation@test.invalid', '{}'::jsonb, null),
  ('a1000000-0000-4000-8000-000000000004', 'manager-invite-activation@test.invalid', '{}'::jsonb, null);

insert into public.organizations (id, name, created_by)
values (
  'a2000000-0000-4000-8000-000000000001',
  'Activation Organization',
  'a1000000-0000-4000-8000-000000000001'
);

insert into public.organization_memberships (
  id, organization_id, user_id, role, status, activated_at
)
values
  ('a3000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'OWNER', 'ACTIVE', statement_timestamp()),
  ('a3000000-0000-4000-8000-000000000002', 'a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 'MANAGER', 'ACTIVE', statement_timestamp()),
  ('a3000000-0000-4000-8000-000000000003', 'a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000003', 'EMPLOYEE', 'INVITED', null),
  ('a3000000-0000-4000-8000-000000000004', 'a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000004', 'MANAGER', 'INVITED', null);

insert into public.branches (id, organization_id, name, created_by)
values (
  'a4000000-0000-4000-8000-000000000001',
  'a2000000-0000-4000-8000-000000000001',
  'Activation Branch',
  'a1000000-0000-4000-8000-000000000001'
);

insert into public.employees (
  id, organization_id, membership_id, full_name, employee_number,
  employment_start_date, created_by
)
values
  ('a5000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000002', 'Activation Manager', 'A-MGR', '2026-01-01', 'a1000000-0000-4000-8000-000000000001'),
  ('a5000000-0000-4000-8000-000000000002', 'a2000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000003', 'Activation Employee', 'A-EMP', '2026-01-01', 'a1000000-0000-4000-8000-000000000001'),
  ('a5000000-0000-4000-8000-000000000003', 'a2000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000004', 'Invited Manager', 'A-INV-MGR', '2026-01-01', 'a1000000-0000-4000-8000-000000000001');

insert into public.employee_branch_assignments (
  organization_id, employee_id, branch_id, assignment_type, start_date, created_by
)
values
  ('a2000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000001', 'PRIMARY', '2026-01-01', 'a1000000-0000-4000-8000-000000000001'),
  ('a2000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000002', 'a4000000-0000-4000-8000-000000000001', 'PRIMARY', '2026-01-01', 'a1000000-0000-4000-8000-000000000001'),
  ('a2000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000003', 'a4000000-0000-4000-8000-000000000001', 'PRIMARY', '2026-01-01', 'a1000000-0000-4000-8000-000000000001');

insert into public.manager_branch_assignments (
  organization_id, manager_membership_id, branch_id, start_date, created_by
)
values (
  'a2000000-0000-4000-8000-000000000001',
  'a3000000-0000-4000-8000-000000000002',
  'a4000000-0000-4000-8000-000000000001',
  '2026-01-01',
  'a1000000-0000-4000-8000-000000000001'
);

select has_table('public', 'employee_activation_tokens', 'activation token table exists');
select has_column('public', 'employee_activation_tokens', 'token_hash', 'only a token hash is persisted');
select has_function('public', 'issue_employee_activation', array['uuid', 'text', 'timestamp with time zone'], 'activation issuer exists');
select isnt(has_table_privilege('anon', 'public.employee_activation_tokens', 'select'), true, 'anonymous users cannot read activation rows');
select isnt(has_table_privilege('authenticated', 'public.employee_activation_tokens', 'select'), true, 'authenticated users cannot read activation rows');

set local role authenticated;
set local request.jwt.claim.sub = 'a1000000-0000-4000-8000-000000000001';

select lives_ok(
  $$select public.issue_employee_activation(
    'a5000000-0000-4000-8000-000000000002',
    repeat('a', 64),
    statement_timestamp() + interval '24 hours'
  )$$,
  'owner can issue an activation token'
);

reset role;
select is((select count(*) from public.employee_activation_tokens where token_hash = repeat('a', 64)), 1::bigint, 'the activation hash is stored');
select is((select count(*) from public.employee_activation_tokens where token_hash = 'raw-token'), 0::bigint, 'a raw token is never stored');

set local role authenticated;
set local request.jwt.claim.sub = 'a1000000-0000-4000-8000-000000000001';
select lives_ok(
  $$select public.issue_employee_activation(
    'a5000000-0000-4000-8000-000000000002',
    repeat('b', 64),
    statement_timestamp() + interval '24 hours'
  )$$,
  'owner can regenerate an activation token'
);

reset role;
select ok((select revoked_at is not null from public.employee_activation_tokens where token_hash = repeat('a', 64)), 'regeneration revokes the previous token');
select is((select count(*) from public.employee_activation_tokens where employee_id = 'a5000000-0000-4000-8000-000000000002' and used_at is null and revoked_at is null), 1::bigint, 'only one current token remains');

set local role authenticated;
set local request.jwt.claim.sub = 'a1000000-0000-4000-8000-000000000002';
select lives_ok(
  $$select public.issue_employee_activation(
    'a5000000-0000-4000-8000-000000000002',
    repeat('c', 64),
    statement_timestamp() + interval '24 hours'
  )$$,
  'assigned manager can regenerate an employee activation token'
);
select throws_ok(
  $$select public.issue_employee_activation(
    'a5000000-0000-4000-8000-000000000003',
    repeat('d', 64),
    statement_timestamp() + interval '24 hours'
  )$$,
  '42501', null,
  'manager cannot issue activation for another manager'
);

reset role;
update public.organization_memberships
set status = 'ACTIVE', activated_at = statement_timestamp()
where id = 'a3000000-0000-4000-8000-000000000003';
set local role authenticated;
set local request.jwt.claim.sub = 'a1000000-0000-4000-8000-000000000001';
select throws_ok(
  $$select public.issue_employee_activation(
    'a5000000-0000-4000-8000-000000000002',
    repeat('e', 64),
    statement_timestamp() + interval '24 hours'
  )$$,
  '23514', null,
  'active membership cannot receive a new activation token'
);
select throws_ok(
  $$select public.issue_employee_activation(
    'a5000000-0000-4000-8000-000000000003',
    repeat('f', 64),
    statement_timestamp() + interval '8 days'
  )$$,
  '23514', null,
  'activation lifetime cannot exceed seven days'
);
select throws_ok(
  $$select public.issue_employee_activation(
    'a5000000-0000-4000-8000-000000000003',
    'not-a-hash',
    statement_timestamp() + interval '24 hours'
  )$$,
  '23514', null,
  'invalid activation hashes are rejected'
);

reset role;
select throws_ok(
  $$delete from public.employee_activation_tokens where token_hash = repeat('c', 64)$$,
  'P0001', null,
  'activation history cannot be deleted'
);
select is(
  (select count(*) from public.audit_logs where resource_type = 'employee_activation_token' and (coalesce(before_state, '{}'::jsonb)::text || coalesce(after_state, '{}'::jsonb)::text) ilike '%aaaaaaaa%'),
  0::bigint,
  'audit states never contain activation token hashes'
);
select ok(
  (select count(*) >= 3 from public.audit_logs where resource_type = 'employee_activation_token'),
  'activation issue and revocation actions are audited'
);

select * from finish();
rollback;
