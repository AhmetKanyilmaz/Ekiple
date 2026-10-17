begin;

create extension if not exists pgtap with schema extensions;
select plan(49);

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('a1100000-0000-4000-8000-000000000001', 'owner-announcement@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('a1100000-0000-4000-8000-000000000002', 'manager-announcement@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('a1100000-0000-4000-8000-000000000003', 'employee-announcement@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('a1100000-0000-4000-8000-000000000004', 'unscoped-manager-announcement@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('a1100000-0000-4000-8000-000000000005', 'other-owner-announcement@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('a1100000-0000-4000-8000-000000000006', 'inactive-employee-announcement@test.invalid', '{}'::jsonb, statement_timestamp());

insert into public.organizations (id, name, created_by) values
  ('a1200000-0000-4000-8000-000000000001', 'Announcement Org', 'a1100000-0000-4000-8000-000000000001'),
  ('a1200000-0000-4000-8000-000000000002', 'Other Announcement Org', 'a1100000-0000-4000-8000-000000000005');

insert into public.organization_memberships (id, organization_id, user_id, role, status, activated_at) values
  ('a1300000-0000-4000-8000-000000000001', 'a1200000-0000-4000-8000-000000000001', 'a1100000-0000-4000-8000-000000000001', 'OWNER', 'ACTIVE', statement_timestamp()),
  ('a1300000-0000-4000-8000-000000000002', 'a1200000-0000-4000-8000-000000000001', 'a1100000-0000-4000-8000-000000000002', 'MANAGER', 'ACTIVE', statement_timestamp()),
  ('a1300000-0000-4000-8000-000000000003', 'a1200000-0000-4000-8000-000000000001', 'a1100000-0000-4000-8000-000000000003', 'EMPLOYEE', 'ACTIVE', statement_timestamp()),
  ('a1300000-0000-4000-8000-000000000004', 'a1200000-0000-4000-8000-000000000001', 'a1100000-0000-4000-8000-000000000004', 'MANAGER', 'ACTIVE', statement_timestamp()),
  ('a1300000-0000-4000-8000-000000000005', 'a1200000-0000-4000-8000-000000000002', 'a1100000-0000-4000-8000-000000000005', 'OWNER', 'ACTIVE', statement_timestamp()),
  ('a1300000-0000-4000-8000-000000000006', 'a1200000-0000-4000-8000-000000000001', 'a1100000-0000-4000-8000-000000000006', 'EMPLOYEE', 'ACTIVE', statement_timestamp());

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
) values
(
  'a1500000-0000-4000-8000-000000000001', 'a1200000-0000-4000-8000-000000000001',
  'a1300000-0000-4000-8000-000000000003', 'Çalışan Duyuru', 'ANN-001',
  current_date - 100, 'a1100000-0000-4000-8000-000000000001'
),
(
  'a1500000-0000-4000-8000-000000000002', 'a1200000-0000-4000-8000-000000000001',
  'a1300000-0000-4000-8000-000000000006', 'Pasif Çalışan', 'ANN-002',
  current_date - 100, 'a1100000-0000-4000-8000-000000000001'
);
update public.employees
set status = 'INACTIVE', deactivated_at = statement_timestamp()
where id = 'a1500000-0000-4000-8000-000000000002';

insert into public.employee_branch_assignments (
  id, organization_id, employee_id, branch_id, assignment_type, start_date, created_by
) values
(
  'a1600000-0000-4000-8000-000000000001', 'a1200000-0000-4000-8000-000000000001',
  'a1500000-0000-4000-8000-000000000001', 'a1400000-0000-4000-8000-000000000001',
  'PRIMARY', current_date - 100, 'a1100000-0000-4000-8000-000000000001'
),
(
  'a1600000-0000-4000-8000-000000000002', 'a1200000-0000-4000-8000-000000000001',
  'a1500000-0000-4000-8000-000000000001', 'a1400000-0000-4000-8000-000000000002',
  'SUPPORT', current_date - 1, 'a1100000-0000-4000-8000-000000000001'
),
(
  'a1600000-0000-4000-8000-000000000003', 'a1200000-0000-4000-8000-000000000001',
  'a1500000-0000-4000-8000-000000000002', 'a1400000-0000-4000-8000-000000000001',
  'PRIMARY', current_date - 100, 'a1100000-0000-4000-8000-000000000001'
);

select has_table('public', 'announcements', 'announcements table exists');
select has_table('public', 'announcement_branches', 'announcement branches table exists');
select has_table('public', 'announcement_recipients', 'announcement recipients table exists');
select has_function(
  'public', 'publish_announcement',
  array['text', 'text', 'announcement_target_type', 'uuid[]', 'timestamp with time zone'],
  'atomic announcement publication RPC exists'
);
select has_function(
  'public', 'withdraw_announcement', array['uuid', 'text'],
  'owner withdrawal RPC exists'
);
select has_function(
  'public', 'mark_announcement_read', array['uuid'],
  'recipient-scoped read RPC exists'
);
select has_function(
  'public', 'list_managed_announcements', array['uuid'],
  'management reporting aggregate RPC exists'
);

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

set local role authenticated;
set local request.jwt.claim.sub = 'a1100000-0000-4000-8000-000000000001';
select lives_ok(
  $$select set_config('app.organization_announcement', public.publish_announcement(
    'Genel duyuru', 'Tüm aktif çalışanlar için duyuru.', 'ORGANIZATION', array[]::uuid[],
    statement_timestamp() + interval '1 day'
  )::text, true)$$,
  'owner publishes to the whole organization'
);
select is(
  (select count(*) from public.announcement_recipients where announcement_id = current_setting('app.organization_announcement')::uuid),
  1::bigint, 'organization publication freezes only active employees'
);
select is(
  (select recipient_count from public.list_managed_announcements(current_setting('app.organization_announcement')::uuid)),
  1::bigint, 'management reporting counts recipients in the database'
);
select is(
  (select count(*) from public.announcement_recipients where announcement_id = current_setting('app.organization_announcement')::uuid and notification_id is not null),
  1::bigint, 'publication creates one in-app notification per recipient'
);
select is(
  (select count(*) from public.announcement_branches where announcement_id = current_setting('app.organization_announcement')::uuid),
  0::bigint, 'organization publication has no branch targets'
);
select lives_ok(
  $$select set_config('app.branch_announcement', public.publish_announcement(
    'İki şube duyurusu', 'Birden fazla şubede görev alanlar için.', 'BRANCHES',
    array['a1400000-0000-4000-8000-000000000001'::uuid, 'a1400000-0000-4000-8000-000000000002'::uuid], null
  )::text, true)$$,
  'owner publishes to selected branches'
);
select is(
  (select count(*) from public.announcement_recipients where announcement_id = current_setting('app.branch_announcement')::uuid),
  1::bigint, 'employee assigned to two target branches receives one recipient row'
);
select is(
  (select count(*) from public.announcement_recipients where announcement_id = current_setting('app.branch_announcement')::uuid and notification_id is not null),
  1::bigint, 'multi-branch employee receives one notification'
);
select is(
  (select count(*) from public.announcement_recipients where announcement_id = current_setting('app.branch_announcement')::uuid and membership_id = 'a1300000-0000-4000-8000-000000000006'),
  0::bigint, 'inactive employee is excluded from branch publication'
);
select lives_ok(
  $$select public.publish_announcement('Limit 3', 'Veritabanı yayın sınırı testi.', 'ORGANIZATION', array[]::uuid[], null)$$,
  'owner can publish a third announcement within the database limit'
);
select lives_ok(
  $$select public.publish_announcement('Limit 4', 'Veritabanı yayın sınırı testi.', 'ORGANIZATION', array[]::uuid[], null)$$,
  'owner can publish a fourth announcement within the database limit'
);
select lives_ok(
  $$select public.publish_announcement('Limit 5', 'Veritabanı yayın sınırı testi.', 'ORGANIZATION', array[]::uuid[], null)$$,
  'owner can publish a fifth announcement within the database limit'
);
select throws_ok(
  $$select public.publish_announcement('Limit 6', 'Veritabanı yayın sınırı testi.', 'ORGANIZATION', array[]::uuid[], null)$$,
  'P0003', null, 'database rejects publication beyond the per-user limit'
);

set local request.jwt.claim.sub = 'a1100000-0000-4000-8000-000000000002';
select is(
  (select count(*) from public.announcements where id = current_setting('app.branch_announcement')::uuid),
  0::bigint, 'manager cannot read reporting for an announcement that also targets an unauthorized branch'
);
select lives_ok(
  $$select public.publish_announcement(
    'Manager duyurusu', 'Yetkili şube duyurusu.', 'BRANCHES',
    array['a1400000-0000-4000-8000-000000000001'::uuid], null
  )$$,
  'manager publishes to a currently authorized branch'
);
select throws_ok(
  $$select public.publish_announcement(
    'Karışık kapsam', 'Tüm hedefler atomik reddedilmelidir.', 'BRANCHES',
    array['a1400000-0000-4000-8000-000000000001'::uuid, 'a1400000-0000-4000-8000-000000000002'::uuid], null
  )$$,
  '42501', null, 'one unauthorized branch rejects the full manager publication'
);
select is((select count(*) from public.announcements where title = 'Karışık kapsam'), 0::bigint, 'mixed-scope rejection leaves no partial announcement');
select throws_ok(
  $$select public.publish_announcement('Manager geneli', 'Yetkisiz organizasyon duyurusu.', 'ORGANIZATION', array[]::uuid[], null)$$,
  '42501', null, 'manager cannot publish organization-wide announcements'
);
select throws_ok(
  $$select public.withdraw_announcement(current_setting('app.organization_announcement')::uuid, 'Manager geri çekemez.')$$,
  '42501', null, 'manager cannot withdraw an announcement'
);

set local request.jwt.claim.sub = 'a1100000-0000-4000-8000-000000000001';
select lives_ok(
  $$select public.withdraw_announcement(current_setting('app.organization_announcement')::uuid, 'Bilgi artık geçerli değil.')$$,
  'owner withdraws with a reason'
);
select is(
  (select withdrawal_reason from public.announcements where id = current_setting('app.organization_announcement')::uuid),
  'Bilgi artık geçerli değil.', 'withdrawal reason remains visible in history'
);
select ok(
  (select count(*) from public.audit_logs where resource_type = 'announcements' and resource_id = current_setting('app.organization_announcement')::uuid) >= 2,
  'publication and withdrawal are audited'
);

reset role;
select throws_ok(
  $$update public.announcements set title = 'Değiştirildi' where id = current_setting('app.branch_announcement')::uuid$$,
  'P0001', null, 'published title and body are immutable'
);

set local role authenticated;
set local request.jwt.claim.sub = 'a1100000-0000-4000-8000-000000000003';
select lives_ok(
  $$select public.mark_announcement_read(current_setting('app.branch_announcement')::uuid)$$,
  'recipient marks an announcement read'
);
select ok(
  (select read_at is not null from public.announcement_recipients where announcement_id = current_setting('app.branch_announcement')::uuid and recipient_user_id = 'a1100000-0000-4000-8000-000000000003'),
  'first read timestamp is stored'
);
do $capture$
begin
  perform set_config(
    'app.first_announcement_read_at',
    (select read_at::text from public.announcement_recipients where announcement_id = current_setting('app.branch_announcement')::uuid and recipient_user_id = 'a1100000-0000-4000-8000-000000000003'),
    true
  );
end
$capture$;
select lives_ok(
  $$select public.mark_announcement_read(current_setting('app.branch_announcement')::uuid)$$,
  'repeated read is idempotent'
);
select is(
  (select read_at::text from public.announcement_recipients where announcement_id = current_setting('app.branch_announcement')::uuid and recipient_user_id = 'a1100000-0000-4000-8000-000000000003'),
  current_setting('app.first_announcement_read_at'), 'repeated read preserves the first timestamp'
);
select ok(
  (select notification.read_at is not null
   from public.announcement_recipients recipient
   join public.notifications notification on notification.id = recipient.notification_id
   where recipient.announcement_id = current_setting('app.branch_announcement')::uuid),
  'marking an announcement read also marks its notification read'
);

set local request.jwt.claim.sub = 'a1100000-0000-4000-8000-000000000006';
select throws_ok(
  $$select public.mark_announcement_read(current_setting('app.branch_announcement')::uuid)$$,
  'P0002', null, 'another employee cannot mark a recipient announcement read'
);

select * from finish();
rollback;
