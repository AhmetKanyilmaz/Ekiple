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

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
values
  (
    '00000000-0000-0000-0000-000000000000',
    '10000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated',
    'manager@demo.local', extensions.crypt('CalisanDemo!2026', extensions.gen_salt('bf')),
    statement_timestamp(), '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"Demo Şube Yöneticisi"}'::jsonb, statement_timestamp(),
    statement_timestamp(), '', '', '', ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '10000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated',
    'employee@demo.local', extensions.crypt('CalisanDemo!2026', extensions.gen_salt('bf')),
    statement_timestamp(), '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"Demo Çalışanı"}'::jsonb, statement_timestamp(),
    statement_timestamp(), '', '', '', ''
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
), (
  '30000000-0000-4000-8000-000000000002',
  '20000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000002',
  'MANAGER', 'ACTIVE', statement_timestamp()
), (
  '30000000-0000-4000-8000-000000000003',
  '20000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000003',
  'EMPLOYEE', 'ACTIVE', statement_timestamp()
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

insert into public.manager_branch_assignments (
  organization_id, manager_membership_id, branch_id, start_date, created_by
) values (
  '20000000-0000-4000-8000-000000000001',
  '30000000-0000-4000-8000-000000000002',
  '40000000-0000-4000-8000-000000000001',
  current_date - 365,
  '10000000-0000-4000-8000-000000000001'
);

insert into public.employees (
  id, organization_id, membership_id, full_name, employee_number, job_title,
  employment_start_date, created_by
) values
  (
    '50000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000002',
    'Demo Şube Yöneticisi', 'M-001', 'Şube Yöneticisi', current_date - 365,
    '10000000-0000-4000-8000-000000000001'
  ),
  (
    '50000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000003',
    'Demo Çalışanı', 'C-001', 'Satış Görevlisi', current_date - 90,
    '10000000-0000-4000-8000-000000000001'
  );

insert into public.employee_private_details (employee_id, organization_id, email)
values
  ('50000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'manager@demo.local'),
  ('50000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 'employee@demo.local');

insert into public.employee_branch_assignments (
  organization_id, employee_id, branch_id, assignment_type, start_date, created_by
) values
  ('20000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'PRIMARY', current_date - 365, '10000000-0000-4000-8000-000000000001'),
  ('20000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000001', 'PRIMARY', current_date - 90, '10000000-0000-4000-8000-000000000001');

insert into public.shift_templates (
  id, organization_id, branch_id, name, start_time, end_time,
  expected_break_minutes, late_tolerance_minutes,
  early_departure_tolerance_minutes, created_by
) values (
  '60000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000001',
  'Gündüz Vardiyası', '09:00', '18:00', 60, 10, 10,
  '10000000-0000-4000-8000-000000000001'
);

insert into public.shift_assignments (
  organization_id, employee_id, branch_id, shift_template_id,
  planned_local_date, planned_start_at, planned_end_at, plan_snapshot, created_by
) values (
  '20000000-0000-4000-8000-000000000001',
  '50000000-0000-4000-8000-000000000002',
  '40000000-0000-4000-8000-000000000001',
  '60000000-0000-4000-8000-000000000001',
  private.organization_local_date('20000000-0000-4000-8000-000000000001'),
  (private.organization_local_date('20000000-0000-4000-8000-000000000001')::text || ' 09:00 Europe/Istanbul')::timestamptz,
  (private.organization_local_date('20000000-0000-4000-8000-000000000001')::text || ' 18:00 Europe/Istanbul')::timestamptz,
  '{"name":"Gündüz Vardiyası","startTime":"09:00:00","endTime":"18:00:00","isOvernight":false,"expectedBreakMinutes":60,"lateToleranceMinutes":10,"earlyDepartureToleranceMinutes":10,"timezone":"Europe/Istanbul","ruleVersion":1}'::jsonb,
  '10000000-0000-4000-8000-000000000001'
);

insert into public.qr_entry_points (
  id, organization_id, branch_id, name, created_by
) values (
  '70000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000001',
  'Personel Girişi',
  '10000000-0000-4000-8000-000000000001'
);

insert into public.leave_balance_transactions (
  organization_id, employee_id, leave_type, amount_days, transaction_type,
  reason, created_by
) values (
  '20000000-0000-4000-8000-000000000001',
  '50000000-0000-4000-8000-000000000002',
  'ANNUAL', 14, 'MANUAL_ADJUSTMENT', 'Demo yıllık izin hakkı',
  '10000000-0000-4000-8000-000000000001'
);
