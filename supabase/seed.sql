-- Synthetic local-development data only. Never use these credentials in a
-- deployed environment.

insert into auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at,
  confirmation_token,
  recovery_token,
  email_change_token_new,
  email_change
)
values (
  '00000000-0000-0000-0000-000000000000',
  '10000000-0000-4000-8000-000000000001',
  'authenticated',
  'authenticated',
  'owner@demo.local',
  extensions.crypt('CalisanDemo!2026', extensions.gen_salt('bf')),
  statement_timestamp(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{"display_name":"Demo İşletme Sahibi"}'::jsonb,
  statement_timestamp(),
  statement_timestamp(),
  '',
  '',
  '',
  ''
);

insert into public.organizations (
  id,
  name,
  timezone,
  settings,
  created_by
)
values (
  '20000000-0000-4000-8000-000000000001',
  'Demo İşletme',
  'Europe/Istanbul',
  '{"weekStartsOn":1}'::jsonb,
  '10000000-0000-4000-8000-000000000001'
);

insert into public.organization_memberships (
  id,
  organization_id,
  user_id,
  role,
  status,
  activated_at
)
values (
  '30000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  'OWNER',
  'ACTIVE',
  statement_timestamp()
);

insert into public.branches (
  id,
  organization_id,
  name,
  address,
  description,
  created_by
)
values (
  '40000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  'Merkez Şube',
  'Kadıköy, İstanbul',
  'Yerel geliştirme için sentetik demo şubesi.',
  '10000000-0000-4000-8000-000000000001'
);
