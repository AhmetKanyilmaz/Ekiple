begin;

create extension if not exists pgtap with schema extensions;
select plan(40);

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('b1000000-0000-4000-8000-000000000001', 'owner-leave@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('b1000000-0000-4000-8000-000000000002', 'manager-leave@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('b1000000-0000-4000-8000-000000000003', 'employee-leave@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('b1000000-0000-4000-8000-000000000004', 'other-manager-leave@test.invalid', '{}'::jsonb, statement_timestamp());

insert into public.organizations (id, name, created_by)
values ('b2000000-0000-4000-8000-000000000001', 'Leave Organization', 'b1000000-0000-4000-8000-000000000001');

insert into public.organization_memberships (id, organization_id, user_id, role, status, activated_at) values
  ('b3000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'OWNER', 'ACTIVE', statement_timestamp()),
  ('b3000000-0000-4000-8000-000000000002', 'b2000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002', 'MANAGER', 'ACTIVE', statement_timestamp()),
  ('b3000000-0000-4000-8000-000000000003', 'b2000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000003', 'EMPLOYEE', 'ACTIVE', statement_timestamp()),
  ('b3000000-0000-4000-8000-000000000004', 'b2000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000004', 'MANAGER', 'ACTIVE', statement_timestamp());

insert into public.branches (id, organization_id, name, created_by) values
  ('b4000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-000000000001', 'Leave Branch', 'b1000000-0000-4000-8000-000000000001'),
  ('b4000000-0000-4000-8000-000000000002', 'b2000000-0000-4000-8000-000000000001', 'Other Branch', 'b1000000-0000-4000-8000-000000000001');

insert into public.manager_branch_assignments (organization_id, manager_membership_id, branch_id, start_date, created_by) values
  ('b2000000-0000-4000-8000-000000000001', 'b3000000-0000-4000-8000-000000000002', 'b4000000-0000-4000-8000-000000000001', current_date - 30, 'b1000000-0000-4000-8000-000000000001'),
  ('b2000000-0000-4000-8000-000000000001', 'b3000000-0000-4000-8000-000000000004', 'b4000000-0000-4000-8000-000000000002', current_date - 30, 'b1000000-0000-4000-8000-000000000001');

insert into public.employees (id, organization_id, membership_id, full_name, employee_number, employment_start_date, created_by)
values ('b5000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-000000000001', 'b3000000-0000-4000-8000-000000000003', 'Leave Employee', 'L-001', current_date - 60, 'b1000000-0000-4000-8000-000000000001');

insert into public.employee_branch_assignments (organization_id, employee_id, branch_id, assignment_type, start_date, created_by)
values ('b2000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000001', 'b4000000-0000-4000-8000-000000000001', 'PRIMARY', current_date - 60, 'b1000000-0000-4000-8000-000000000001');

select has_table('public', 'leave_requests', 'leave request table exists');
select has_table('public', 'leave_balance_transactions', 'immutable leave balance ledger exists');
select has_table('public', 'leave_request_documents', 'leave document metadata table exists');
select is((select public::text from storage.buckets where id = 'leave-documents'), 'false', 'leave document bucket is private');
select isnt(has_table_privilege('authenticated', 'public.leave_requests', 'insert'), true, 'authenticated users cannot bypass leave command');

set local role authenticated;
set local request.jwt.claim.sub = 'b1000000-0000-4000-8000-000000000003';
select lives_ok(
  $$select public.submit_leave_request('ANNUAL', current_date + 10, current_date + 11, 'FULL_DAY', 'Aile ziyareti için yıllık izin')$$,
  'active employee can submit leave'
);
select is((select branch_id from public.leave_requests limit 1), 'b4000000-0000-4000-8000-000000000001'::uuid, 'request stores branch snapshot');
select is((select duration_days from public.leave_requests limit 1), 2.00::numeric, 'full day duration is calculated');
select is((select status::text from public.leave_requests limit 1), 'PENDING', 'new leave is pending');
select set_config('app.test_leave_request_id', (select id::text from public.leave_requests limit 1), true);

reset role;
select is(
  (select count(*) from public.notifications where notification_type = 'LEAVE_SUBMITTED' and organization_id = 'b2000000-0000-4000-8000-000000000001'),
  2::bigint,
  'owner and scoped manager are notified'
);
set local role authenticated;
set local request.jwt.claim.sub = 'b1000000-0000-4000-8000-000000000003';
select is((select count(*) from public.leave_requests), 1::bigint, 'employee can read own leave');
select throws_ok(
  $$select public.submit_leave_request('SICK', current_date + 11, current_date + 12, 'FULL_DAY', 'Çakışan hastalık izni')$$,
  '23P01', null, 'overlapping active leave is rejected'
);

reset role;
set local role authenticated;
set local request.jwt.claim.sub = 'b1000000-0000-4000-8000-000000000004';
select is((select count(*) from public.leave_requests), 0::bigint, 'out-of-scope manager cannot read leave');
select throws_ok(
  $$select public.review_leave_request(current_setting('app.test_leave_request_id')::uuid, 'APPROVED', 'Uygun', null)$$,
  '42501', null, 'out-of-scope manager cannot review leave'
);

reset role;
set local role authenticated;
set local request.jwt.claim.sub = 'b1000000-0000-4000-8000-000000000002';
select is((select count(*) from public.leave_requests), 1::bigint, 'scoped manager can read leave');
select lives_ok(
  $$select public.review_leave_request(current_setting('app.test_leave_request_id')::uuid, 'APPROVED', 'İzin uygun bulundu', null)$$,
  'scoped manager can approve leave'
);
select is((select status::text from public.leave_requests), 'APPROVED', 'approval records status');
select is((select sum(amount_days) from public.leave_balance_transactions), -2.00::numeric, 'annual leave approval deducts balance');

reset role;
select is(
  (select count(*) from public.notifications where notification_type = 'LEAVE_APPROVED' and organization_id = 'b2000000-0000-4000-8000-000000000001'),
  1::bigint,
  'employee receives approval notification'
);
select throws_ok($$update public.leave_balance_transactions set amount_days = 99$$, 'P0001', null, 'leave ledger is immutable');

set local role authenticated;
set local request.jwt.claim.sub = 'b1000000-0000-4000-8000-000000000001';
select lives_ok(
  $$select public.adjust_leave_balance('b5000000-0000-4000-8000-000000000001', 'ANNUAL', 10, 'Dönem başlangıç hakkı')$$,
  'owner can add annual leave entitlement'
);
select is((select sum(amount_days) from public.leave_balance_transactions), 8.00::numeric, 'ledger total returns current annual balance');
select lives_ok(
  $$select public.register_leave_document(
    current_setting('app.test_leave_request_id')::uuid,
    'b2000000-0000-4000-8000-000000000001/' || current_setting('app.test_leave_request_id') || '/report.pdf',
    'report.pdf', 'application/pdf', 1024
  )$$,
  'authorized user can register private document metadata'
);
select is((select count(*) from public.leave_request_documents), 1::bigint, 'document metadata is retained');
select throws_ok(
  $$select public.register_leave_document(
    current_setting('app.test_leave_request_id')::uuid,
    'wrong/path.pdf', 'path.pdf', 'application/pdf', 1024
  )$$,
  '22023', null, 'document path must remain in tenant and request scope'
);

reset role;
set local role authenticated;
set local request.jwt.claim.sub = 'b1000000-0000-4000-8000-000000000002';
select lives_ok(
  $$select public.cancel_leave_request(current_setting('app.test_leave_request_id')::uuid, 'Çalışma planı değişti')$$,
  'scoped manager can cancel approved leave'
);
select is((select status::text from public.leave_requests), 'CANCELLED', 'cancelled leave retains historical status');
select is((select sum(amount_days) from public.leave_balance_transactions), 10.00::numeric, 'cancelled annual leave restores balance');

reset role;
select is(
  (select count(*) from public.notifications where notification_type = 'LEAVE_CANCELLED' and organization_id = 'b2000000-0000-4000-8000-000000000001'),
  1::bigint,
  'employee receives cancellation notification'
);
select throws_ok($$delete from public.leave_requests$$, 'P0001', null, 'historical leave request cannot be deleted');
select ok((select count(*) from public.audit_logs where resource_type in ('leave_requests', 'leave_balance_transactions', 'leave_request_documents')) >= 5, 'leave changes create audit records');

set local role authenticated;
set local request.jwt.claim.sub = 'b1000000-0000-4000-8000-000000000003';
select lives_ok(
  $$select public.submit_leave_request('ANNUAL', current_date + 20, current_date + 21, 'FULL_DAY', 'Onaydan sonra iptal edilecek yıllık izin')$$,
  'employee can submit a second leave request for an independent date range'
);
select set_config(
  'app.employee_cancel_leave_request_id',
  (select id::text from public.leave_requests where start_date = current_date + 20),
  true
);

reset role;
set local role authenticated;
set local request.jwt.claim.sub = 'b1000000-0000-4000-8000-000000000002';
select lives_ok(
  $$select public.review_leave_request(current_setting('app.employee_cancel_leave_request_id')::uuid, 'APPROVED', 'Uygun', null)$$,
  'scoped manager can approve the second leave request'
);

reset role;
set local role authenticated;
set local request.jwt.claim.sub = 'b1000000-0000-4000-8000-000000000003';
select lives_ok(
  $$select public.cancel_leave_request(current_setting('app.employee_cancel_leave_request_id')::uuid, 'Plan değişti')$$,
  'employee can cancel own approved leave and restore the balance'
);
select is(
  (select status::text from public.leave_requests where id = current_setting('app.employee_cancel_leave_request_id')::uuid),
  'CANCELLED',
  'employee cancellation keeps the approved request as historical cancelled data'
);
select is((select sum(amount_days) from public.leave_balance_transactions), 10.00::numeric, 'employee cancellation restores annual leave balance');

reset role;
select is(
  (select count(*) from public.notifications where notification_type = 'LEAVE_CANCELLED' and organization_id = 'b2000000-0000-4000-8000-000000000001'),
  3::bigint,
  'employee cancellation notifies the owner and assigned manager'
);
select is(
  (
    select count(*)
    from public.notifications
    where notification_type = 'LEAVE_CANCELLED'
      and payload ->> 'leaveRequestId' = current_setting('app.employee_cancel_leave_request_id')
      and recipient_user_id in (
        'b1000000-0000-4000-8000-000000000001'::uuid,
        'b1000000-0000-4000-8000-000000000002'::uuid
      )
  ),
  2::bigint,
  'employee cancellation reaches the owner and the assigned branch manager'
);
select is(
  (
    select count(*)
    from public.notifications
    where notification_type = 'LEAVE_CANCELLED'
      and payload ->> 'leaveRequestId' = current_setting('app.employee_cancel_leave_request_id')
      and recipient_user_id = 'b1000000-0000-4000-8000-000000000004'::uuid
  ),
  0::bigint,
  'employee cancellation excludes managers without branch scope'
);
select is(
  (
    select count(*)
    from public.notifications
    where notification_type = 'LEAVE_CANCELLED'
      and payload ->> 'leaveRequestId' = current_setting('app.employee_cancel_leave_request_id')
      and recipient_user_id = 'b1000000-0000-4000-8000-000000000003'::uuid
  ),
  0::bigint,
  'employee cancellation does not send a redundant notification to the employee'
);

select * from finish();
rollback;
