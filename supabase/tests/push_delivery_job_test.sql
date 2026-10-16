begin;

create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('c1000000-0000-4000-8000-000000000001', 'push-user@test.invalid', '{}'::jsonb, statement_timestamp()),
  ('c1000000-0000-4000-8000-000000000002', 'push-other@test.invalid', '{}'::jsonb, statement_timestamp());
insert into public.organizations (id, name, created_by) values
  ('c2000000-0000-4000-8000-000000000001', 'Push Org', 'c1000000-0000-4000-8000-000000000001');
insert into public.organization_memberships (
  id, organization_id, user_id, role, status, activated_at, deactivated_at
) values
  ('c3000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', 'EMPLOYEE', 'ACTIVE', statement_timestamp(), null),
  ('c3000000-0000-4000-8000-000000000002', 'c2000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000002', 'EMPLOYEE', 'INACTIVE', null, statement_timestamp());

set local role authenticated;
set local request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000001';
select lives_ok(
  $$select public.register_push_device('ExpoPushToken[push-user-1]', 'IOS', 'Test phone')$$,
  'active member registers a push device'
);
select is(
  (select count(*) from public.push_devices where revoked_at is null),
  1::bigint,
  'registered device is active'
);
select lives_ok(
  $$select public.revoke_push_device((select id from public.push_devices limit 1))$$,
  'user revokes own device'
);
select ok((select revoked_at is not null from public.push_devices limit 1), 'revocation is persisted');

select lives_ok(
  $$select public.register_push_device('ExpoPushToken[push-user-1]', 'ANDROID', 'Replacement')$$,
  'same user can reactivate the same token'
);
reset role;

insert into public.notifications (
  id, organization_id, recipient_user_id, notification_type, title, body,
  payload, deduplication_key
) values (
  'c4000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000001',
  'c1000000-0000-4000-8000-000000000001', 'SHIFT_REMINDER', 'Reminder',
  'Shift begins soon', '{"target":"shift","shiftAssignmentId":"shift-1"}',
  'push-test:1'
);

select is(
  jsonb_array_length(public.claim_push_deliveries(50)),
  1,
  'claim queues and returns one eligible delivery'
);
select is(
  jsonb_array_length(public.claim_push_deliveries(50)),
  0,
  'processing delivery cannot be claimed twice'
);

select lives_ok(
  $$select public.record_push_delivery_result(
    (select id from public.notification_push_deliveries limit 1),
    'RETRY', null, 'HTTP_503', false
  )$$,
  'temporary failure schedules a retry'
);
select ok(
  (select status = 'RETRY' and attempt_count = 1 and next_attempt_at > statement_timestamp()
   from public.notification_push_deliveries limit 1),
  'retry uses a future backoff time'
);

select * from finish();
rollback;
