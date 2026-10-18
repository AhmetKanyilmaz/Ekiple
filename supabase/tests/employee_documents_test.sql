begin;

create extension if not exists pgtap with schema extensions;
select plan(43);

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('d1100000-0000-4000-8000-000000000001', 'owner-doc@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('d1100000-0000-4000-8000-000000000002', 'manager-doc@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('d1100000-0000-4000-8000-000000000003', 'employee-doc@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('d1100000-0000-4000-8000-000000000004', 'other-owner-doc@test.invalid', '{}'::jsonb, statement_timestamp());

insert into public.organizations (id, name, created_by) values
  ('d1200000-0000-4000-8000-000000000001', 'Document Org', 'd1100000-0000-4000-8000-000000000001'),
  ('d1200000-0000-4000-8000-000000000002', 'Other Document Org', 'd1100000-0000-4000-8000-000000000004');
insert into public.organization_memberships (id, organization_id, user_id, role, status, activated_at) values
  ('d1300000-0000-4000-8000-000000000001', 'd1200000-0000-4000-8000-000000000001', 'd1100000-0000-4000-8000-000000000001', 'OWNER', 'ACTIVE', statement_timestamp()),
  ('d1300000-0000-4000-8000-000000000002', 'd1200000-0000-4000-8000-000000000001', 'd1100000-0000-4000-8000-000000000002', 'MANAGER', 'ACTIVE', statement_timestamp()),
  ('d1300000-0000-4000-8000-000000000003', 'd1200000-0000-4000-8000-000000000001', 'd1100000-0000-4000-8000-000000000003', 'EMPLOYEE', 'ACTIVE', statement_timestamp()),
  ('d1300000-0000-4000-8000-000000000004', 'd1200000-0000-4000-8000-000000000002', 'd1100000-0000-4000-8000-000000000004', 'OWNER', 'ACTIVE', statement_timestamp());
insert into public.branches (id, organization_id, name, created_by) values
  ('d1400000-0000-4000-8000-000000000001', 'd1200000-0000-4000-8000-000000000001', 'Merkez', 'd1100000-0000-4000-8000-000000000001');
insert into public.manager_branch_assignments (id, organization_id, manager_membership_id, branch_id, start_date, created_by) values
  ('d1410000-0000-4000-8000-000000000001', 'd1200000-0000-4000-8000-000000000001', 'd1300000-0000-4000-8000-000000000002', 'd1400000-0000-4000-8000-000000000001', current_date - 1, 'd1100000-0000-4000-8000-000000000001');
insert into public.employees (id, organization_id, membership_id, full_name, employee_number, employment_start_date, created_by) values
  ('d1500000-0000-4000-8000-000000000001', 'd1200000-0000-4000-8000-000000000001', 'd1300000-0000-4000-8000-000000000003', 'Belge Çalışanı', 'DOC-001', current_date - 100, 'd1100000-0000-4000-8000-000000000001');
insert into public.employee_branch_assignments (id, organization_id, employee_id, branch_id, assignment_type, start_date, created_by) values
  ('d1600000-0000-4000-8000-000000000001', 'd1200000-0000-4000-8000-000000000001', 'd1500000-0000-4000-8000-000000000001', 'd1400000-0000-4000-8000-000000000001', 'PRIMARY', current_date - 100, 'd1100000-0000-4000-8000-000000000001');

select has_table('public', 'document_types', 'document types table exists');
select has_table('public', 'employee_documents', 'employee documents table exists');
select ok((select not public from storage.buckets where id = 'employee-documents'), 'employee documents bucket is private');
select has_function('public', 'create_document_type', array['uuid', 'text', 'boolean', 'integer[]'], 'document type creation RPC exists');
select has_function('public', 'create_employee_document', array['uuid', 'uuid', 'uuid', 'uuid', 'text', 'text', 'text', 'integer', 'date', 'date'], 'document upload metadata RPC exists');
select has_function('public', 'replace_employee_document', array['uuid', 'uuid', 'uuid', 'text', 'text', 'text', 'integer', 'date', 'date'], 'atomic document replacement RPC exists');
select has_function('public', 'detect_expiring_documents', array['date'], 'document expiry detection RPC exists');

insert into public.document_types (id, organization_id, name, requires_expiry, reminder_days, created_by) values
  ('d1700000-0000-4000-8000-000000000001', 'd1200000-0000-4000-8000-000000000001', 'Sertifika', true, array[30,7,1], 'd1100000-0000-4000-8000-000000000001'),
  ('d1700000-0000-4000-8000-000000000002', 'd1200000-0000-4000-8000-000000000001', 'Kimlik', false, array[30,7,1], 'd1100000-0000-4000-8000-000000000001');
insert into public.employee_documents (id, organization_id, employee_id, document_type_id, display_name, storage_path, mime_type, size_bytes, issued_on, expires_on, version, status, uploaded_by) values
  ('d1800000-0000-4000-8000-000000000001', 'd1200000-0000-4000-8000-000000000001', 'd1500000-0000-4000-8000-000000000001', 'd1700000-0000-4000-8000-000000000001', 'Sertifika.pdf', 'd1200000-0000-4000-8000-000000000001/d1500000-0000-4000-8000-000000000001/d1800000-0000-4000-8000-000000000001/1', 'application/pdf', 1024, current_date, current_date + 30, 1, 'CURRENT', 'd1100000-0000-4000-8000-000000000001');
insert into storage.objects (bucket_id, name, owner_id) values
  ('employee-documents', 'd1200000-0000-4000-8000-000000000001/d1500000-0000-4000-8000-000000000001/d1800000-0000-4000-8000-000000000001/1', 'd1100000-0000-4000-8000-000000000001');

set local role authenticated;
set local request.jwt.claim.sub = 'd1100000-0000-4000-8000-000000000001';
select is((select count(*) from public.employee_documents), 1::bigint, 'owner reads all organization document metadata');
select is((select count(*) from public.document_types), 2::bigint, 'owner reads organization document types');

set local request.jwt.claim.sub = 'd1100000-0000-4000-8000-000000000002';
select is((select count(*) from public.employee_documents), 1::bigint, 'scoped manager reads employee documents');
select is((select count(*) from public.document_types), 2::bigint, 'manager reads organization document types');
reset role;
set local role service_role;
select lives_ok($$select public.create_employee_document('d1100000-0000-4000-8000-000000000002', 'd1800000-0000-4000-8000-000000000002', 'd1500000-0000-4000-8000-000000000001', 'd1700000-0000-4000-8000-000000000002', 'Kimlik.png', 'd1200000-0000-4000-8000-000000000001/d1500000-0000-4000-8000-000000000001/d1800000-0000-4000-8000-000000000002/1', 'image/png', 200, null, null)$$, 'server registers metadata for a scoped manager');
select lives_ok($$select public.replace_employee_document('d1100000-0000-4000-8000-000000000002', 'd1800000-0000-4000-8000-000000000002', 'd1800000-0000-4000-8000-000000000003', 'Kimlik yeni.png', 'd1200000-0000-4000-8000-000000000001/d1500000-0000-4000-8000-000000000001/d1800000-0000-4000-8000-000000000003/2', 'image/png', 220, null, null)$$, 'server atomically replaces for a scoped manager');
select is((select status from public.employee_documents where id = 'd1800000-0000-4000-8000-000000000002'), 'SUPERSEDED'::public.employee_document_status, 'replacement preserves prior version as superseded');
select is((select version from public.employee_documents where id = 'd1800000-0000-4000-8000-000000000003'), 2, 'replacement creates the next current version');

set local role authenticated;
set local request.jwt.claim.sub = 'd1100000-0000-4000-8000-000000000003';
select is((select count(*) from public.employee_documents), 3::bigint, 'employee reads own document metadata');
select is((select count(*) from public.document_types), 2::bigint, 'employee reads organization document types');
select throws_ok($$insert into public.employee_documents (organization_id, employee_id, document_type_id, display_name, storage_path, mime_type, size_bytes, version, status, uploaded_by) values ('d1200000-0000-4000-8000-000000000001', 'd1500000-0000-4000-8000-000000000001', 'd1700000-0000-4000-8000-000000000001', 'Yetkisiz.pdf', 'forged/path', 'application/pdf', 10, 2, 'CURRENT', 'd1100000-0000-4000-8000-000000000003')$$, '42501', null, 'employee cannot upload metadata directly');
select throws_ok($$select public.create_employee_document('d1100000-0000-4000-8000-000000000003', 'd1800000-0000-4000-8000-000000000004', 'd1500000-0000-4000-8000-000000000001', 'd1700000-0000-4000-8000-000000000002', 'Yetkisiz.png', 'd1200000-0000-4000-8000-000000000001/d1500000-0000-4000-8000-000000000001/d1800000-0000-4000-8000-000000000004/1', 'image/png', 20, null, null)$$, '42501', null, 'authenticated clients cannot invoke upload metadata RPC directly');

set local request.jwt.claim.sub = 'd1100000-0000-4000-8000-000000000004';
select is((select count(*) from public.employee_documents), 0::bigint, 'cross-tenant owner cannot read documents');
select is((select count(*) from public.document_types), 0::bigint, 'cross-tenant owner cannot read document types');

set local request.jwt.claim.sub = 'd1100000-0000-4000-8000-000000000002';
select is((select count(*) from storage.objects where bucket_id = 'employee-documents'), 0::bigint, 'authenticated users cannot directly enumerate document objects');
select throws_ok($$insert into storage.objects (bucket_id, name, owner_id) values ('employee-documents', 'forged/path', 'd1100000-0000-4000-8000-000000000002')$$, '42501', null, 'authenticated users cannot directly upload document objects');

reset role;
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('d1100000-0000-4000-8000-000000000005', 'outside-manager-doc@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('d1100000-0000-4000-8000-000000000006', 'inactive-employee-doc@test.invalid', '{}'::jsonb, statement_timestamp());
insert into public.organization_memberships (id, organization_id, user_id, role, status, activated_at) values
  ('d1300000-0000-4000-8000-000000000005', 'd1200000-0000-4000-8000-000000000001', 'd1100000-0000-4000-8000-000000000005', 'MANAGER', 'ACTIVE', statement_timestamp()),
  ('d1300000-0000-4000-8000-000000000006', 'd1200000-0000-4000-8000-000000000001', 'd1100000-0000-4000-8000-000000000006', 'EMPLOYEE', 'ACTIVE', statement_timestamp());
insert into public.employees (id, organization_id, membership_id, full_name, employee_number, employment_start_date, status, deactivated_at, created_by) values
  ('d1500000-0000-4000-8000-000000000002', 'd1200000-0000-4000-8000-000000000001', 'd1300000-0000-4000-8000-000000000006', 'Pasif Belge Çalışanı', 'DOC-002', current_date - 100, 'INACTIVE', statement_timestamp(), 'd1100000-0000-4000-8000-000000000001');
insert into public.employee_branch_assignments (id, organization_id, employee_id, branch_id, assignment_type, start_date, created_by) values
  ('d1600000-0000-4000-8000-000000000002', 'd1200000-0000-4000-8000-000000000001', 'd1500000-0000-4000-8000-000000000002', 'd1400000-0000-4000-8000-000000000001', 'PRIMARY', current_date - 100, 'd1100000-0000-4000-8000-000000000001');
insert into public.document_types (id, organization_id, name, requires_expiry, reminder_days, created_by) values
  ('d1700000-0000-4000-8000-000000000003', 'd1200000-0000-4000-8000-000000000001', 'Özel hatırlatma', true, array[14], 'd1100000-0000-4000-8000-000000000001'),
  ('d1700000-0000-4000-8000-000000000004', 'd1200000-0000-4000-8000-000000000001', 'Yedi gün belgesi', true, array[7], 'd1100000-0000-4000-8000-000000000001'),
  ('d1700000-0000-4000-8000-000000000005', 'd1200000-0000-4000-8000-000000000001', 'Bir gün belgesi', true, array[1], 'd1100000-0000-4000-8000-000000000001'),
  ('d1700000-0000-4000-8000-000000000006', 'd1200000-0000-4000-8000-000000000001', 'Süresi geçmiş belge', true, array[30], 'd1100000-0000-4000-8000-000000000001');
insert into public.employee_documents (id, organization_id, employee_id, document_type_id, display_name, storage_path, mime_type, size_bytes, issued_on, expires_on, version, status, uploaded_by, superseded_at) values
  ('d1800000-0000-4000-8000-000000000004', 'd1200000-0000-4000-8000-000000000001', 'd1500000-0000-4000-8000-000000000001', 'd1700000-0000-4000-8000-000000000004', 'Yedi gün.pdf', 'd1200000-0000-4000-8000-000000000001/d1500000-0000-4000-8000-000000000001/d1800000-0000-4000-8000-000000000004/1', 'application/pdf', 1024, current_date, current_date + 7, 1, 'CURRENT', 'd1100000-0000-4000-8000-000000000001', null),
  ('d1800000-0000-4000-8000-000000000005', 'd1200000-0000-4000-8000-000000000001', 'd1500000-0000-4000-8000-000000000001', 'd1700000-0000-4000-8000-000000000005', 'Bir gün.png', 'd1200000-0000-4000-8000-000000000001/d1500000-0000-4000-8000-000000000001/d1800000-0000-4000-8000-000000000005/1', 'image/png', 1024, current_date, current_date + 1, 1, 'CURRENT', 'd1100000-0000-4000-8000-000000000001', null),
  ('d1800000-0000-4000-8000-000000000006', 'd1200000-0000-4000-8000-000000000001', 'd1500000-0000-4000-8000-000000000001', 'd1700000-0000-4000-8000-000000000003', 'Özel gün.pdf', 'd1200000-0000-4000-8000-000000000001/d1500000-0000-4000-8000-000000000001/d1800000-0000-4000-8000-000000000006/1', 'application/pdf', 1024, current_date, current_date + 14, 1, 'CURRENT', 'd1100000-0000-4000-8000-000000000001', null),
  ('d1800000-0000-4000-8000-000000000007', 'd1200000-0000-4000-8000-000000000001', 'd1500000-0000-4000-8000-000000000001', 'd1700000-0000-4000-8000-000000000006', 'Süresi geçen.pdf', 'd1200000-0000-4000-8000-000000000001/d1500000-0000-4000-8000-000000000001/d1800000-0000-4000-8000-000000000007/1', 'application/pdf', 1024, current_date - 10, current_date - 1, 1, 'CURRENT', 'd1100000-0000-4000-8000-000000000001', null),
  ('d1800000-0000-4000-8000-000000000008', 'd1200000-0000-4000-8000-000000000001', 'd1500000-0000-4000-8000-000000000001', 'd1700000-0000-4000-8000-000000000004', 'Eski sürüm.pdf', 'd1200000-0000-4000-8000-000000000001/d1500000-0000-4000-8000-000000000001/d1800000-0000-4000-8000-000000000008/2', 'application/pdf', 1024, current_date, current_date + 7, 2, 'SUPERSEDED', 'd1100000-0000-4000-8000-000000000001', statement_timestamp()),
  ('d1800000-0000-4000-8000-000000000009', 'd1200000-0000-4000-8000-000000000001', 'd1500000-0000-4000-8000-000000000002', 'd1700000-0000-4000-8000-000000000001', 'Pasif çalışan.pdf', 'd1200000-0000-4000-8000-000000000001/d1500000-0000-4000-8000-000000000002/d1800000-0000-4000-8000-000000000009/1', 'application/pdf', 1024, current_date, current_date + 7, 1, 'CURRENT', 'd1100000-0000-4000-8000-000000000001', null);
set local role service_role;
select lives_ok($$select public.detect_expiring_documents(current_date)$$, 'expiry job runs for current document versions');
select is((select count(*) from public.notifications where deduplication_key like 'document-expiry:%:30'), 2::bigint, '30-day boundary notifies owner and scoped manager');
select is((select count(*) from public.notifications where deduplication_key like 'document-expiry:%:7'), 2::bigint, '7-day boundary notifies owner and scoped manager');
select is((select count(*) from public.notifications where deduplication_key like 'document-expiry:%:1'), 2::bigint, '1-day boundary notifies owner and scoped manager');
select is((select count(*) from public.notifications where deduplication_key like 'document-expiry:%:EXPIRED'), 2::bigint, 'expired document notifies owner and scoped manager');
select is((select count(*) from public.notifications where deduplication_key like 'document-expiry:%:14'), 2::bigint, 'custom reminder day creates notifications');
select is((select count(*) from public.notifications where payload ->> 'documentId' = 'd1800000-0000-4000-8000-000000000008'), 0::bigint, 'superseded document does not create expiry notifications');
select is((select count(*) from public.notifications where payload ->> 'documentId' = 'd1800000-0000-4000-8000-000000000009'), 0::bigint, 'inactive employee document does not create expiry notifications');
select is((select count(*) from public.notifications where recipient_user_id = 'd1100000-0000-4000-8000-000000000005'), 0::bigint, 'manager without branch scope receives no expiry notifications');
select lives_ok($$select public.detect_expiring_documents(current_date)$$, 'repeated expiry job is idempotent');
select is((select count(*) from public.notifications where notification_type = 'DOCUMENT_EXPIRING'), 10::bigint, 'repeated expiry job does not duplicate notifications');
reset role;
update public.manager_branch_assignments set end_date = current_date - 1, ended_by = 'd1100000-0000-4000-8000-000000000001' where id = 'd1410000-0000-4000-8000-000000000001';
set local role authenticated;
set local request.jwt.claim.sub = 'd1100000-0000-4000-8000-000000000002';
select is((select count(*) from public.employee_documents), 0::bigint, 'manager immediately loses metadata access after scope ends');

reset role;
select throws_ok($$update public.employee_documents set version = 2 where id = 'd1800000-0000-4000-8000-000000000001'$$, 'P0001', null, 'document version metadata is immutable');
select throws_ok($$delete from public.employee_documents where id = 'd1800000-0000-4000-8000-000000000001'$$, 'P0001', null, 'document history cannot be deleted');
select throws_ok($$update public.document_types set organization_id = 'd1200000-0000-4000-8000-000000000002' where id = 'd1700000-0000-4000-8000-000000000001'$$, 'P0001', null, 'document type tenant is immutable');
select throws_ok($$delete from public.document_types where id = 'd1700000-0000-4000-8000-000000000001'$$, '23503', null, 'used document types cannot be deleted');
select throws_ok($$insert into public.employee_documents (organization_id, employee_id, document_type_id, display_name, storage_path, mime_type, size_bytes, issued_on, expires_on, version, status, uploaded_by) values ('d1200000-0000-4000-8000-000000000001', 'd1500000-0000-4000-8000-000000000001', 'd1700000-0000-4000-8000-000000000001', 'Eksik.pdf', 'opaque/path', 'application/pdf', 10, current_date, null, 2, 'CURRENT', 'd1100000-0000-4000-8000-000000000001')$$, '23514', null, 'types requiring expiry reject missing expiry');
select throws_ok($$insert into public.employee_documents (organization_id, employee_id, document_type_id, display_name, storage_path, mime_type, size_bytes, issued_on, expires_on, version, status, uploaded_by) values ('d1200000-0000-4000-8000-000000000001', 'd1500000-0000-4000-8000-000000000001', 'd1700000-0000-4000-8000-000000000001', 'Tarih.pdf', 'opaque/path-2', 'application/pdf', 10, current_date, current_date - 1, 2, 'CURRENT', 'd1100000-0000-4000-8000-000000000001')$$, '23514', null, 'expiry cannot precede issue date');
select is((select count(*) from public.audit_logs where resource_type = 'employee_documents'), 10::bigint, 'document creation and replacement are audited');
select is((select count(*) from public.employee_documents where storage_path like 'd1200000%/d1500000%/%/%'), 9::bigint, 'stored object paths are tenant and employee scoped');

select * from finish();
rollback;
