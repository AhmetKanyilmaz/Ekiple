begin;

create extension if not exists pgtap with schema extensions;

select plan(14);

select has_function(
  'public',
  'create_owner_organization',
  array['text'],
  'owner organization command exists'
);

select function_returns(
  'public',
  'create_owner_organization',
  array['text'],
  'uuid',
  'owner organization command returns its id'
);

insert into auth.users (
  id,
  email,
  email_confirmed_at,
  raw_user_meta_data
)
values
  (
    'c0000000-0000-4000-8000-000000000001',
    'new-owner@test.invalid',
    statement_timestamp(),
    '{"display_name":"New Owner"}'::jsonb
  ),
  (
    'c0000000-0000-4000-8000-000000000002',
    'unconfirmed-owner@test.invalid',
    null,
    '{"display_name":"Unconfirmed Owner"}'::jsonb
  ),
  (
    'c0000000-0000-4000-8000-000000000003',
    'existing-member@test.invalid',
    statement_timestamp(),
    '{"display_name":"Existing Member"}'::jsonb
  );

insert into public.organizations (id, name, created_by)
values (
  'cc000000-0000-4000-8000-000000000003',
  'Existing Organization',
  'c0000000-0000-4000-8000-000000000003'
);

insert into public.organization_memberships (
  organization_id,
  user_id,
  role,
  status,
  activated_at
)
values (
  'cc000000-0000-4000-8000-000000000003',
  'c0000000-0000-4000-8000-000000000003',
  'EMPLOYEE',
  'ACTIVE',
  statement_timestamp()
);

set local role authenticated;
set local request.jwt.claim.sub = 'c0000000-0000-4000-8000-000000000001';

create temporary table owner_registration_result as
select public.create_owner_organization('  New Company  ') as organization_id;

select is(
  (select count(*) from owner_registration_result),
  1::bigint,
  'confirmed user can create one organization'
);

select is(
  (
    select organization.name
    from public.organizations organization
    join owner_registration_result result on result.organization_id = organization.id
  ),
  'New Company',
  'organization name is trimmed server-side'
);

select is(
  (
    select organization.created_by
    from public.organizations organization
    join owner_registration_result result on result.organization_id = organization.id
  ),
  'c0000000-0000-4000-8000-000000000001'::uuid,
  'authenticated user becomes the organization creator'
);

select is(
  (
    select membership.role::text
    from public.organization_memberships membership
    join owner_registration_result result
      on result.organization_id = membership.organization_id
  ),
  'OWNER',
  'registration creates an owner membership'
);

select is(
  (
    select membership.status::text
    from public.organization_memberships membership
    join owner_registration_result result
      on result.organization_id = membership.organization_id
  ),
  'ACTIVE',
  'owner membership is active immediately after verified registration'
);

select ok(
  (
    select membership.activated_at is not null
    from public.organization_memberships membership
    join owner_registration_result result
      on result.organization_id = membership.organization_id
  ),
  'owner membership records its activation time'
);

select is(
  (select display_name from public.profiles where id = 'c0000000-0000-4000-8000-000000000001'),
  'New Owner',
  'auth signup creates the owner profile'
);

select ok(
  (
    select count(*) >= 2
    from public.audit_logs audit
    join owner_registration_result result
      on result.organization_id = audit.organization_id
  ),
  'organization and owner membership creation are audited'
);

select throws_ok(
  $$select public.create_owner_organization('Second Company')$$,
  '23505',
  'user already has an organization membership',
  'a user cannot bootstrap a second active organization'
);

set local request.jwt.claim.sub = 'c0000000-0000-4000-8000-000000000002';

select throws_ok(
  $$select public.create_owner_organization('Unconfirmed Company')$$,
  '42501',
  'email confirmation required',
  'unconfirmed email cannot create an organization'
);

set local request.jwt.claim.sub = 'c0000000-0000-4000-8000-000000000003';

select throws_ok(
  $$select public.create_owner_organization('Member Company')$$,
  '23505',
  'user already has an organization membership',
  'an existing active member cannot create another tenant'
);

reset role;
set local role anon;
set local request.jwt.claim.sub = '';

select throws_ok(
  $$select public.create_owner_organization('Anonymous Company')$$,
  '42501',
  null,
  'anonymous users cannot execute the registration command'
);

select * from finish();
rollback;
