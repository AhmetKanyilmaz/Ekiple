begin;

create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('a1100000-0000-4000-8000-000000000001', 'owner-announcement@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('a1100000-0000-4000-8000-000000000002', 'manager-announcement@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('a1100000-0000-4000-8000-000000000003', 'employee-announcement@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('a1100000-0000-4000-8000-000000000004', 'unscoped-manager-announcement@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('a1100000-0000-4000-8000-000000000005', 'other-owner-announcement@test.invalid', '{}'::jsonb, statement_timestamp());

insert into public.organizations (id, name, created_by) values
  ('a1200000-0000-4000-8000-000000000001', 'Announcement Org', 'a1100000-0000-4000-8000-000000000001'),
  ('a1200000-0000-4000-8000-000000000002', 'Other Announcement Org', 'a1100000-0000-4000-8000-000000000005');

insert into public.organization_memberships (id, organization_id, user_id, role, status, activated_at) values
  ('a1300000-0000-4000-8000-000000000001', 'a1200000-0000-4000-8000-000000000001', 'a1100000-0000-4000-8000-000000000001', 'OWNER', 'ACTIVE', statement_timestamp()),
  ('a1300000-0000-4000-8000-000000000002', 'a1200000-0000-4000-8000-000000000001', 'a1100000-0000-4000-8000-000000000002', 'MANAGER', 'ACTIVE', statement_timestamp()),
  ('a1300000-0000-4000-8000-000000000003', 'a1200000-0000-4000-8000-000000000001', 'a1100000-0000-4000-8000-000000000003', 'EMPLOYEE', 'ACTIVE', statement_timestamp()),
  ('a1300000-0000-4000-8000-000000000004', 'a1200000-0000-4000-8000-000000000001', 'a1100000-0000-4000-8000-000000000004', 'MANAGER', 'ACTIVE', statement_timestamp()),
  ('a1300000-0000-4000-8000-000000000005', 'a1200000-0000-4000-8000-000000000002', 'a1100000-0000-4000-8000-000000000005', 'OWNER', 'ACTIVE', statement_timestamp());

insert into public.branches (id, organization_id, name, created_by) values
  ('a1400000-0000-4000-8000-000000000001', 'a1200000-0000-4000-8000-000000000001', 'Merkez', 'a1100000-0000-4000-8000-000000000001'),
  ('a1400000-0000-4000-8000-000000000002', 'a1200000-0000-4000-8000-000000000001', 'Destek', 'a1100000-0000-4000-8000-000000000001'),
  ('a1400000-0000-4000-8000-000000000003', 'a1200000-0000-4000-8000-000000000002', 'Başka Şube', 'a1100000-0000-4000-8000-000000000005');

insert into public.manager_branch_assignments (
  organization_id, manager_membership_id, branch_id, start_date, created_by
) values (
  'a1200000-0000-4000-8000-000000000001', 'a1300000-0000-4000-8000-000000000002',
  'a1400000-0000-4000-8000-000000000001', current_date - 1,
  'a1100000-0000-4000-8000-000000000001'
);

insert into public.employees (
  id, organization_id, membership_id, full_name, employee_number,
  employment_start_date, created_by
) values (
  'a1500000-0000-4000-8000-000000000001', 'a1200000-0000-4000-8000-000000000001',
  'a1300000-0000-4000-8000-000000000003', 'Çalışan Duyuru', 'ANN-001',
  current_date - 100, 'a1100000-0000-4000-8000-000000000001'
);

insert into public.employee_branch_assignments (
  id, organization_id, employee_id, branch_id, assignment_type, start_date, created_by
) values (
  'a1600000-0000-4000-8000-000000000001', 'a1200000-0000-4000-8000-000000000001',
  'a1500000-0000-4000-8000-000000000001', 'a1400000-0000-4000-8000-000000000001',
  'PRIMARY', current_date - 100, 'a1100000-0000-4000-8000-000000000001'
);

select has_table('public', 'announcements', 'announcements table exists');
select has_table('public', 'announcement_branches', 'announcement branches table exists');
select has_table('public', 'announcement_recipients', 'announcement recipients table exists');

insert into public.announcements (
  id, organization_id, title, body, target_type, created_by
) values (
  'a1700000-0000-4000-8000-000000000001', 'a1200000-0000-4000-8000-000000000001',
  'Şube duyurusu', 'Yayın anında sabitlenen duyuru.', 'BRANCHES',
  'a1100000-0000-4000-8000-000000000001'
);
insert into public.announcement_branches (
  announcement_id, organization_id, branch_id
) values (
  'a1700000-0000-4000-8000-000000000001', 'a1200000-0000-4000-8000-000000000001',
  'a1400000-0000-4000-8000-000000000001'
);
insert into public.announcement_recipients (
  id, organization_id, announcement_id, membership_id, recipient_user_id
) values (
  'a1800000-0000-4000-8000-000000000001', 'a1200000-0000-4000-8000-000000000001',
  'a1700000-0000-4000-8000-000000000001', 'a1300000-0000-4000-8000-000000000003',
  'a1100000-0000-4000-8000-000000000003'
);

set local role authenticated;
set local request.jwt.claim.sub = 'a1100000-0000-4000-8000-000000000001';
select is((select count(*) from public.announcements), 1::bigint, 'owner reads organization announcements');

set local request.jwt.claim.sub = 'a1100000-0000-4000-8000-000000000002';
select is((select count(*) from public.announcements), 1::bigint, 'scoped manager reads targeted branch announcement');
select is((select count(*) from public.announcement_recipients), 1::bigint, 'scoped manager reads recipient reporting rows');

set local request.jwt.claim.sub = 'a1100000-0000-4000-8000-000000000004';
select is((select count(*) from public.announcements), 0::bigint, 'unscoped manager cannot read branch announcement');

set local request.jwt.claim.sub = 'a1100000-0000-4000-8000-000000000003';
select is((select count(*) from public.announcements), 1::bigint, 'employee reads own frozen announcement');
select is((select count(*) from public.announcement_recipients), 1::bigint, 'employee reads own recipient row');
select throws_ok(
  $$insert into public.announcements (organization_id, title, body, target_type, created_by) values ('a1200000-0000-4000-8000-000000000001', 'Yetkisiz', 'Doğrudan yazma kapalıdır.', 'ORGANIZATION', 'a1100000-0000-4000-8000-000000000003')$$,
  '42501', null, 'employee cannot write announcements directly'
);

set local request.jwt.claim.sub = 'a1100000-0000-4000-8000-000000000005';
select is((select count(*) from public.announcements), 0::bigint, 'cross-tenant owner cannot read announcements');
select is((select count(*) from public.announcement_recipients), 0::bigint, 'cross-tenant owner cannot read recipients');

reset role;
update public.employee_branch_assignments
set end_date = current_date - 1, ended_by = 'a1100000-0000-4000-8000-000000000001'
where id = 'a1600000-0000-4000-8000-000000000001';
insert into public.employee_branch_assignments (
  organization_id, employee_id, branch_id, assignment_type, start_date, created_by
) values (
  'a1200000-0000-4000-8000-000000000001', 'a1500000-0000-4000-8000-000000000001',
  'a1400000-0000-4000-8000-000000000002', 'PRIMARY', current_date,
  'a1100000-0000-4000-8000-000000000001'
);

set local role authenticated;
set local request.jwt.claim.sub = 'a1100000-0000-4000-8000-000000000003';
select is((select count(*) from public.announcements), 1::bigint, 'branch transfer preserves historical announcement access');

reset role;
select throws_ok(
  $$update public.announcement_recipients set membership_id = 'a1300000-0000-4000-8000-000000000001' where id = 'a1800000-0000-4000-8000-000000000001'$$,
  'P0001', null, 'recipient identity is immutable'
);
select throws_ok(
  $$delete from public.announcement_recipients where id = 'a1800000-0000-4000-8000-000000000001'$$,
  'P0001', null, 'recipient history cannot be deleted'
);
select throws_ok(
  $$delete from public.announcements where id = 'a1700000-0000-4000-8000-000000000001'$$,
  'P0001', null, 'published announcements cannot be deleted'
);

select * from finish();
rollback;
