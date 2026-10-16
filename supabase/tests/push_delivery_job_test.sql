begin;

create extension if not exists pgtap with schema extensions;
select plan(21);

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
  payload, deduplication_key, created_at
) values
(
  'c4000000-0000-4000-8000-000000000002', 'c2000000-0000-4000-8000-000000000001',
  'c1000000-0000-4000-8000-000000000001', 'ACCOUNT', 'Old notice',
  'Created before this phone opted in', '{}'::jsonb, 'push-test:old',
  statement_timestamp() - interval '1 day'
), (
  'c4000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000001',
  'c1000000-0000-4000-8000-000000000001', 'ACCOUNT', 'Current notice',
  'Created after this phone opted in', '{}'::jsonb, 'push-test:1',
  statement_timestamp()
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
    (select claim_token from public.notification_push_deliveries limit 1),
    'RETRY', null, 'HTTP_503', false
  )$$,
  'temporary failure schedules a retry'
);
select ok(
  (select status = 'RETRY' and attempt_count = 1 and next_attempt_at > statement_timestamp()
   from public.notification_push_deliveries limit 1),
  'retry uses a future backoff time'
);

update public.notification_push_deliveries
set status = 'PROCESSING',
    claim_token = 'c5000000-0000-4000-8000-000000000001',
    claim_expires_at = statement_timestamp() - interval '1 second'
where notification_id = 'c4000000-0000-4000-8000-000000000001';
select is(
  jsonb_array_length(public.claim_push_deliveries(50)),
  1,
  'an expired processing lease is reclaimed after a worker interruption'
);
select ok(
  (select claim_token is not null and claim_expires_at > statement_timestamp()
   from public.notification_push_deliveries
   where notification_id = 'c4000000-0000-4000-8000-000000000001'),
  'a reclaimed delivery receives a fresh bounded lease'
);

update public.notification_push_deliveries
set attempt_count = 28
where notification_id = 'c4000000-0000-4000-8000-000000000001';
select lives_ok(
  $$select public.record_push_delivery_result(
    (select id from public.notification_push_deliveries where notification_id = 'c4000000-0000-4000-8000-000000000001'),
    (select claim_token from public.notification_push_deliveries where notification_id = 'c4000000-0000-4000-8000-000000000001'),
    'RETRY', null, 'HTTP_503', false
  )$$,
  'high retry attempts never overflow the bounded backoff'
);
select is(
  (select status::text from public.notification_push_deliveries where notification_id = 'c4000000-0000-4000-8000-000000000001'),
  'FAILED',
  'a delivery exceeding the maximum retry count is terminally failed'
);

insert into public.notifications (
  id, organization_id, recipient_user_id, notification_type, title, body,
  payload, deduplication_key
) values (
  'c4000000-0000-4000-8000-000000000003', 'c2000000-0000-4000-8000-000000000001',
  'c1000000-0000-4000-8000-000000000001', 'ACCOUNT', 'Queued notice',
  'Must stop after revocation', '{}'::jsonb, 'push-test:revoke'
);
insert into public.notification_push_deliveries (
  organization_id, notification_id, push_device_id
) select organization_id, 'c4000000-0000-4000-8000-000000000003', id
from public.push_devices limit 1;

set local role authenticated;
set local request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000001';
select lives_ok(
  $$select public.revoke_push_device((select id from public.push_devices limit 1))$$,
  'revoking a device cancels its queued delivery work'
);
reset role;
select is(
  (select status::text from public.notification_push_deliveries where notification_id = 'c4000000-0000-4000-8000-000000000003'),
  'FAILED',
  'a revoked device has no claimable queued delivery'
);

update public.organization_memberships
set status = 'ACTIVE', activated_at = statement_timestamp(), deactivated_at = null
where user_id = 'c1000000-0000-4000-8000-000000000002';
set local role authenticated;
set local request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000002';
select lives_ok(
  $$select public.register_push_device('ExpoPushToken[push-user-1]', 'IOS', 'Reassigned phone')$$,
  'a revoked installation token can be assigned to the next authenticated account'
);
reset role;
select is(
  (select user_id from public.push_devices where expo_push_token = 'ExpoPushToken[push-user-1]'),
  'c1000000-0000-4000-8000-000000000002'::uuid,
  'token reassignment changes ownership only after revocation'
);

insert into public.notifications (
  id, organization_id, recipient_user_id, notification_type, title, body,
  payload, deduplication_key
) values (
  'c4000000-0000-4000-8000-000000000005', 'c2000000-0000-4000-8000-000000000001',
  'c1000000-0000-4000-8000-000000000002', 'SHIFT_REMINDER', 'Expired reminder',
  'Must not be delivered', '{"target":"shift","shiftAssignmentId":"expired-shift"}',
  'push-test:expired-reminder'
);
insert into public.notification_push_deliveries (
  organization_id, notification_id, push_device_id
) select organization_id, 'c4000000-0000-4000-8000-000000000005', id
from public.push_devices where user_id = 'c1000000-0000-4000-8000-000000000002';
select is(
  jsonb_array_length(public.claim_push_deliveries(50)),
  0,
  'an expired or invalid shift reminder is not delivered late'
);
select is(
  (select last_error from public.notification_push_deliveries where notification_id = 'c4000000-0000-4000-8000-000000000005'),
  'REMINDER_EXPIRED',
  'expired reminder work is terminally cancelled'
);

insert into public.notifications (
  id, organization_id, recipient_user_id, notification_type, title, body,
  payload, deduplication_key
) values (
  'c4000000-0000-4000-8000-000000000004', 'c2000000-0000-4000-8000-000000000001',
  'c1000000-0000-4000-8000-000000000002', 'ACCOUNT', 'Inactive notice',
  'Must not be delivered', '{}'::jsonb, 'push-test:inactive'
);
insert into public.notification_push_deliveries (
  organization_id, notification_id, push_device_id
) select organization_id, 'c4000000-0000-4000-8000-000000000004', id
from public.push_devices limit 1;
update public.organization_memberships
set status = 'INACTIVE', deactivated_at = statement_timestamp()
where user_id = 'c1000000-0000-4000-8000-000000000002';
select is(
  jsonb_array_length(public.claim_push_deliveries(50)),
  0,
  'inactive membership delivery is rejected at claim time'
);
select is(
  (select status::text from public.notification_push_deliveries where notification_id = 'c4000000-0000-4000-8000-000000000004'),
  'FAILED',
  'inactive membership queued work is terminally cancelled'
);

select * from finish();
rollback;
