begin;

create extension if not exists pgtap with schema extensions;

select plan(17);

select has_table('public', 'profiles', 'profiles table exists');
select has_table('public', 'organizations', 'organizations table exists');
select has_table(
  'public',
  'organization_memberships',
  'organization memberships table exists'
);
select has_table('public', 'audit_logs', 'audit logs table exists');

select ok(
  (
    select relrowsecurity
    from pg_catalog.pg_class
    where oid = 'public.organizations'::regclass
  ),
  'organizations has row level security enabled'
);

insert into auth.users (id, email, raw_user_meta_data)
values
  (
    'a0000000-0000-4000-8000-000000000001',
    'owner-a@test.invalid',
    '{"display_name":"Owner A"}'::jsonb
  ),
  (
    'b0000000-0000-4000-8000-000000000001',
    'owner-b@test.invalid',
    '{"display_name":"Owner B"}'::jsonb
  ),
  (
    'a0000000-0000-4000-8000-000000000002',
    'employee-a@test.invalid',
    '{"display_name":"Employee A"}'::jsonb
  ),
  (
    'a0000000-0000-4000-8000-000000000003',
    'inactive-a@test.invalid',
    '{"display_name":"Inactive A"}'::jsonb
  );

insert into public.organizations (id, name, created_by)
values
  (
    'aa000000-0000-4000-8000-000000000001',
    'Organization A',
    'a0000000-0000-4000-8000-000000000001'
  ),
  (
    'bb000000-0000-4000-8000-000000000001',
    'Organization B',
    'b0000000-0000-4000-8000-000000000001'
  );

insert into public.organization_memberships (
  organization_id,
  user_id,
  role,
  status,
  activated_at,
  deactivated_at
)
values
  (
    'aa000000-0000-4000-8000-000000000001',
    'a0000000-0000-4000-8000-000000000001',
    'OWNER',
    'ACTIVE',
    statement_timestamp(),
    null
  ),
  (
    'bb000000-0000-4000-8000-000000000001',
    'b0000000-0000-4000-8000-000000000001',
    'OWNER',
    'ACTIVE',
    statement_timestamp(),
    null
  ),
  (
    'aa000000-0000-4000-8000-000000000001',
    'a0000000-0000-4000-8000-000000000002',
    'EMPLOYEE',
    'ACTIVE',
    statement_timestamp(),
    null
  ),
  (
    'aa000000-0000-4000-8000-000000000001',
    'a0000000-0000-4000-8000-000000000003',
    'EMPLOYEE',
    'INACTIVE',
    statement_timestamp() - interval '1 day',
    statement_timestamp()
  );

set local role authenticated;
set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000001';

select results_eq(
  $$select id from public.organizations order by id$$,
  $$values ('aa000000-0000-4000-8000-000000000001'::uuid)$$,
  'owner can read only their organization'
);

select is(
  (
    select count(*)
    from public.organizations
    where id = 'bb000000-0000-4000-8000-000000000001'
  ),
  0::bigint,
  'client-supplied organization id cannot expand tenant scope'
);

select results_eq(
  $$select organization_id from public.organization_memberships order by organization_id, user_id$$,
  $$values
    ('aa000000-0000-4000-8000-000000000001'::uuid),
    ('aa000000-0000-4000-8000-000000000001'::uuid),
    ('aa000000-0000-4000-8000-000000000001'::uuid)$$,
  'owner sees memberships only inside their organization'
);

select is(
  (
    select count(*)
    from public.audit_logs
    where organization_id = 'bb000000-0000-4000-8000-000000000001'
  ),
  0::bigint,
  'owner cannot read another organization audit records'
);

select lives_ok(
  $$update public.organizations
    set name = 'Organization A Updated'
    where id = 'aa000000-0000-4000-8000-000000000001'$$,
  'owner can update their organization'
);

select results_eq(
  $$update public.organizations
    set name = 'Unauthorized Update'
    where id = 'bb000000-0000-4000-8000-000000000001'
    returning id$$,
  $$select null::uuid where false$$,
  'owner cannot update another organization'
);

set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000002';

select is(
  (select count(*) from public.audit_logs),
  0::bigint,
  'non-owner member cannot read audit records'
);

select results_eq(
  $$select id from public.organizations$$,
  $$values ('aa000000-0000-4000-8000-000000000001'::uuid)$$,
  'active employee membership can read its organization'
);

set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000003';

select is(
  (select count(*) from public.organizations),
  0::bigint,
  'inactive membership cannot read organization business data'
);

reset role;

select throws_ok(
  $$insert into public.organization_memberships (
      organization_id,
      user_id,
      role,
      status,
      activated_at
    )
    values (
      'bb000000-0000-4000-8000-000000000001',
      'a0000000-0000-4000-8000-000000000001',
      'EMPLOYEE',
      'ACTIVE',
      statement_timestamp()
    )$$,
  '23505',
  null,
  'a user cannot have a second active organization membership'
);

select throws_ok(
  $$update public.audit_logs set action = 'TAMPERED'$$,
  'P0001',
  null,
  'audit records are immutable'
);

set local role anon;

select throws_ok(
  $$select * from public.organizations$$,
  '42501',
  null,
  'anonymous requests have no organization table access'
);

select * from finish();
rollback;
