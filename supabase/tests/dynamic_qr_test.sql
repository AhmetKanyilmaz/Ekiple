begin;

create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at)
values
  ('91000000-0000-4000-8000-000000000001', 'owner-qr@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('91000000-0000-4000-8000-000000000002', 'manager-qr@test.invalid', '{}'::jsonb, statement_timestamp());

insert into public.organizations (id, name, created_by)
values ('92000000-0000-4000-8000-000000000001', 'QR Organization', '91000000-0000-4000-8000-000000000001');

insert into public.organization_memberships (id, organization_id, user_id, role, status, activated_at)
values
  ('93000000-0000-4000-8000-000000000001', '92000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000001', 'OWNER', 'ACTIVE', statement_timestamp()),
  ('93000000-0000-4000-8000-000000000002', '92000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000002', 'MANAGER', 'ACTIVE', statement_timestamp());

insert into public.branches (id, organization_id, name, created_by)
values
  ('94000000-0000-4000-8000-000000000001', '92000000-0000-4000-8000-000000000001', 'QR Merkez', '91000000-0000-4000-8000-000000000001'),
  ('94000000-0000-4000-8000-000000000002', '92000000-0000-4000-8000-000000000001', 'QR Diğer', '91000000-0000-4000-8000-000000000001');

insert into public.manager_branch_assignments (organization_id, manager_membership_id, branch_id, start_date, created_by)
values ('92000000-0000-4000-8000-000000000001', '93000000-0000-4000-8000-000000000002', '94000000-0000-4000-8000-000000000001', '2026-01-01', '91000000-0000-4000-8000-000000000001');

select has_table('public', 'qr_entry_points', 'QR entry point table exists');
select has_table('public', 'qr_display_devices', 'QR display device table exists');

set local role authenticated;
set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000002';

select lives_ok(
  $$select public.create_qr_entry_point('94000000-0000-4000-8000-000000000001', 'Personel Girişi')$$,
  'manager can create an entry point in assigned branch'
);

select throws_ok(
  $$select public.create_qr_entry_point('94000000-0000-4000-8000-000000000002', 'Yasak Giriş')$$,
  '42501', null,
  'manager cannot create an entry point in another branch'
);

select is((select count(*) from public.qr_entry_points), 1::bigint, 'manager RLS exposes only authorized entry points');

set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000001';

select throws_ok(
  $$select public.create_qr_pairing_link(
    (select id from public.qr_entry_points limit 1),
    extensions.digest('too-long', 'sha256'),
    statement_timestamp() + interval '16 minutes'
  )$$,
  '23514', null,
  'pairing link lifetime cannot exceed fifteen minutes'
);

select lives_ok(
  $$select public.create_qr_pairing_link(
    (select id from public.qr_entry_points limit 1),
    extensions.digest('pair-secret', 'sha256'),
    statement_timestamp() + interval '10 minutes'
  )$$,
  'authorized user can create a short-lived pairing link'
);

reset role;

select is(
  (select count(*) from public.qr_pairing_links where encode(token_hash, 'hex') = encode(extensions.digest('pair-secret', 'sha256'), 'hex')),
  1::bigint,
  'only the pairing token hash is stored'
);

update public.qr_pairing_links
set id = '95000000-0000-4000-8000-000000000001'
where used_at is null;

set local role anon;

select lives_ok(
  $$select * from public.consume_qr_pairing_link(
    '95000000-0000-4000-8000-000000000001',
    extensions.digest('pair-secret', 'sha256'),
    'Giriş Tableti',
    extensions.digest('display-secret', 'sha256')
  )$$,
  'anonymous display can consume a valid one-time pairing link'
);

select throws_ok(
  $$select * from public.consume_qr_pairing_link(
    '95000000-0000-4000-8000-000000000001',
    extensions.digest('pair-secret', 'sha256'),
    'İkinci Tablet',
    extensions.digest('display-secret-2', 'sha256')
  )$$,
  'P0002', null,
  'pairing link cannot be reused'
);

reset role;
update public.qr_display_devices
set id = '96000000-0000-4000-8000-000000000001'
where organization_id = '92000000-0000-4000-8000-000000000001'
  and name = 'Giriş Tableti';
set local role anon;

select lives_ok(
  $$select * from public.authenticate_qr_display(
    '96000000-0000-4000-8000-000000000001',
    extensions.digest('display-secret', 'sha256')
  )$$,
  'active display credential authenticates'
);

select throws_ok(
  $$select * from public.authenticate_qr_display(
    '96000000-0000-4000-8000-000000000001',
    extensions.digest('wrong-secret', 'sha256')
  )$$,
  'P0002', null,
  'invalid display credential is rejected'
);

select ok(public.check_api_rate_limit(extensions.digest('rate-key', 'sha256'), 2, 60), 'first rate-limited request passes');
select ok(public.check_api_rate_limit(extensions.digest('rate-key', 'sha256'), 2, 60), 'second rate-limited request passes');
select isnt(public.check_api_rate_limit(extensions.digest('rate-key', 'sha256'), 2, 60), true, 'request over the rate limit is rejected');

reset role;
set local role authenticated;
set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000001';

select lives_ok(
  $$select public.revoke_qr_display('96000000-0000-4000-8000-000000000001')$$,
  'owner can revoke a display credential'
);

reset role;
set local role anon;

select throws_ok(
  $$select * from public.authenticate_qr_display(
    '96000000-0000-4000-8000-000000000001',
    extensions.digest('display-secret', 'sha256')
  )$$,
  'P0002', null,
  'revoked display credential stops working immediately'
);

reset role;
set local role authenticated;
set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000001';

select lives_ok(
  $$select public.configure_qr_entry_point((select id from public.qr_entry_points limit 1), true, true)$$,
  'owner can rotate entry point security version'
);

select is((select security_version from public.qr_entry_points limit 1), 2, 'security rotation increments the version');

select is(
  (
    select count(*) from public.audit_logs
    where before_state::text ilike '%pair-secret%'
       or after_state::text ilike '%display-secret%'
  ),
  0::bigint,
  'QR secrets never appear in audit states'
);

select * from finish();
rollback;
