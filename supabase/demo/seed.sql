-- OPTIONAL public-demo fixtures. Never include this file in the default reset seed.
-- Run through scripts/demo/load-seed.mjs in one transaction after migrations.
-- Stable UUID namespace: d3000000-0000-4000-8000- + (category * 1000 + ordinal).
-- Organization: d3000000-0000-4000-8000-000000000001
-- Owner:        d3000000-0000-4000-8000-000000001001 (owner@workforce-demo.invalid)
-- Managers: category 1 ordinals 2–3; employees: category 1 ordinals 4–11.
-- Categories: 2 memberships, 3 branches, 4 employees, 5 employee assignments,
-- 6 manager assignments, 7 templates, 8 shifts, 9 sessions, 10 events,
-- 11 leave, 12 balances, 13 corrections, 14 adjustments, 15 announcements,
-- 16 recipients, 17 notifications, 18 document types, 19 documents, 20 QR,
-- 21 report periods, 22 report snapshots, 23 Auth identities.
create or replace function pg_temp.demo_uuid(category integer, ordinal integer)
returns uuid language sql immutable as $$
  select ('d3000000-0000-4000-8000-' || lpad((category * 1000 + ordinal)::text, 12, '0'))::uuid;
$$;

do $demo$
declare
  reset_at timestamptz := current_setting('app.demo_reset_at')::timestamptz;
  local_day date := (reset_at at time zone 'Europe/Istanbul')::date;
  -- Keep closed history away from live shifts crossing the first-day midnight.
  history_month date := (date_trunc('month', local_day::timestamp) - interval '2 months')::date;
  org constant uuid := 'd3000000-0000-4000-8000-000000000001';
  owner_id constant uuid := 'd3000000-0000-4000-8000-000000001001';
  existing_settings jsonb;
  fixture_user_id uuid;
  fixture_email text;
  existing_user auth.users%rowtype;
  existing_identity auth.identities%rowtype;
  names text[] := array['Deniz Yılmaz', 'Ece Kaya', 'Mert Demir', 'Elif Aydın', 'Can Arslan', 'Selin Aksoy', 'Burak Çelik', 'Zeynep Şahin', 'Emre Koç', 'Derya Yıldız', 'Onur Güneş'];
  i integer;
  j integer;
  employee_no integer;
  branch_no integer;
  template_no integer;
  start_at timestamptz;
  end_at timestamptz;
  check_in timestamptz;
  check_out timestamptz;
  break_seconds integer;
  snapshot jsonb;
  row_data record;
  report_summary jsonb;
begin
  if reset_at is null or not isfinite(reset_at) then
    raise exception 'A finite app.demo_reset_at timestamp is required';
  end if;
  perform pg_advisory_xact_lock(73003, 2);
  select settings into existing_settings from public.organizations where id = org;
  if found then
    if existing_settings -> 'demo_managed' is distinct from 'true'::jsonb
      or existing_settings ->> 'demo_fixture_version' is distinct from '1' then
      raise exception 'Reserved demo organization is not a managed fixture; refusing to modify it';
    end if;
    if (existing_settings ->> 'demo_reset_at')::timestamptz is distinct from reset_at then
      raise exception 'Demo reset timestamp differs; full schema reset required before loading a new timestamp';
    end if;
    -- Preserve interactive edits and immutable history on an identical retry.
    -- The loader runs verify.sql afterwards, so partial/corrupt fixtures fail closed.
    return;
  end if;

  -- Task 3 may reconcile Auth before loading the tenant. Reuse only the exact
  -- managed ID/email/organization mapping, without updating any credentials or
  -- user/identity fields. Direct seed usage still creates missing Auth records.
  for i in 1..11 loop
    fixture_user_id := pg_temp.demo_uuid(1, i);
    fixture_email := case when i = 1 then 'owner' else 'person-' || i end || '@workforce-demo.invalid';
    if exists(select 1 from auth.users where lower(email) = fixture_email and id <> fixture_user_id) then
      raise exception 'Reserved demo email belongs to another Auth user';
    end if;
    select * into existing_user from auth.users where id = fixture_user_id for update;
    if found then
      if existing_user.raw_app_meta_data -> 'demo_managed' is distinct from 'true'::jsonb
        or existing_user.raw_app_meta_data ->> 'demo_organization_id' is distinct from org::text
        or lower(existing_user.email) is distinct from fixture_email then
        raise exception 'Reserved demo Auth user is not the expected managed identity';
      end if;
    else
      insert into auth.users (
        id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
        confirmation_token, recovery_token, email_change_token_new, email_change,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at
      ) values (
        fixture_user_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', fixture_email,
        extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf')), reset_at - interval '180 days',
        '', '', '', '',
        jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'demo_managed', true, 'demo_organization_id', org),
        jsonb_build_object('display_name', names[i]), reset_at - interval '180 days', reset_at
      );
    end if;
    select * into existing_identity from auth.identities
    where provider = 'email' and provider_id = fixture_user_id::text for update;
    if found then
      if existing_identity.user_id is distinct from fixture_user_id
        or lower(existing_identity.identity_data ->> 'email') is distinct from fixture_email
        or existing_identity.identity_data ->> 'sub' is distinct from fixture_user_id::text then
        raise exception 'Reserved demo email identity does not match the managed Auth user';
      end if;
    else
      -- Any unrelated reserved identity UUID collision remains an insertion error.
      insert into auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at)
      values (pg_temp.demo_uuid(23, i), fixture_user_id::text, fixture_user_id,
        jsonb_build_object('sub', fixture_user_id, 'email', fixture_email, 'email_verified', true),
        'email', reset_at - interval '180 days', reset_at);
    end if;
  end loop;

  -- Remote schema resets preserve Auth but remove profiles. Auth updates do not
  -- fire the insert-only profile trigger; backfill only the validated fixed IDs.
  -- An existing profile belongs to its Auth ID and must remain unchanged.
  insert into public.profiles (id, display_name)
  select pg_temp.demo_uuid(1, ordinal), names[ordinal]
  from generate_series(1, 11) ordinal
  on conflict (id) do nothing;

  insert into public.organizations (id, name, timezone, settings, created_by, created_at, updated_at)
  values (org, 'Mavi Fincan Demo', 'Europe/Istanbul',
    jsonb_build_object('demo_managed', true, 'demo_fixture_version', 1, 'demo_reset_at', reset_at), owner_id, reset_at - interval '180 days', reset_at);
  for i in 1..11 loop
    insert into public.organization_memberships (id, organization_id, user_id, role, status, activated_at, created_at, updated_at)
    values (pg_temp.demo_uuid(2, i), org, pg_temp.demo_uuid(1, i),
      (case when i = 1 then 'OWNER' when i <= 3 then 'MANAGER' else 'EMPLOYEE' end)::public.membership_role,
      'ACTIVE', reset_at - interval '180 days', reset_at - interval '180 days', reset_at);
  end loop;
  for i in 1..2 loop
    insert into public.branches (id, organization_id, name, address, description, created_by, created_at, updated_at)
    values (pg_temp.demo_uuid(3, i), org, case when i = 1 then 'Kadıköy' else 'Beşiktaş' end,
      'Sentetik demo adresi — İstanbul', 'Kafe ve gece hazırlık ekibi', owner_id, reset_at - interval '180 days', reset_at);
    insert into public.qr_entry_points (id, organization_id, branch_id, name, created_by, created_at, updated_at)
    values (pg_temp.demo_uuid(20, i), org, pg_temp.demo_uuid(3, i), 'Personel girişi', owner_id, reset_at - interval '90 days', reset_at);
  end loop;
  for i in 1..3 loop
    insert into public.manager_branch_assignments (id, organization_id, manager_membership_id, branch_id, start_date, created_by, created_at, updated_at)
    values (pg_temp.demo_uuid(6, i), org, pg_temp.demo_uuid(2, case when i <= 2 then 2 else 3 end),
      pg_temp.demo_uuid(3, case when i = 1 then 1 else 2 end), local_day - 180, owner_id, reset_at - interval '180 days', reset_at);
  end loop;
  for i in 1..8 loop
    branch_no := case when i <= 4 then 1 else 2 end;
    insert into public.employees (id, organization_id, membership_id, full_name, employee_number, job_title, employment_start_date, created_by, created_at, updated_at)
    values (pg_temp.demo_uuid(4, i), org, pg_temp.demo_uuid(2, i + 3), names[i + 3], 'DEMO-' || lpad(i::text, 3, '0'),
      case when i % 2 = 0 then 'Barista' else 'Servis uzmanı' end, local_day - 180, owner_id, reset_at - interval '180 days', reset_at);
    insert into public.employee_private_details (employee_id, organization_id, email, created_at, updated_at)
    values (pg_temp.demo_uuid(4, i), org, 'person-' || (i + 3) || '@workforce-demo.invalid', reset_at - interval '180 days', reset_at);
    insert into public.employee_branch_assignments (id, organization_id, employee_id, branch_id, assignment_type, start_date, created_by, created_at, updated_at)
    values (pg_temp.demo_uuid(5, i), org, pg_temp.demo_uuid(4, i), pg_temp.demo_uuid(3, branch_no), 'PRIMARY', local_day - 180, owner_id, reset_at - interval '180 days', reset_at);
  end loop;
  insert into public.employee_branch_assignments (id, organization_id, employee_id, branch_id, assignment_type, start_date, created_by, created_at, updated_at)
  values (pg_temp.demo_uuid(5, 9), org, pg_temp.demo_uuid(4, 7), pg_temp.demo_uuid(3, 1), 'SUPPORT', local_day - 30, owner_id, reset_at - interval '30 days', reset_at);

  for i in 1..3 loop
    insert into public.shift_templates (id, organization_id, name, start_time, end_time, expected_break_minutes, late_tolerance_minutes, early_departure_tolerance_minutes, created_by, created_at, updated_at)
    values (pg_temp.demo_uuid(7, i), org, (array['Gündüz', 'Erken servis', 'Gece hazırlık'])[i],
      (array['09:00', '06:00', '22:00'])[i]::time, (array['18:00', '14:00', '06:00'])[i]::time,
      60, 5, 5, owner_id, reset_at - interval '90 days', reset_at);
  end loop;
  for i in 1..13 loop
    employee_no := case when i <= 8 then i when i = 9 or i = 13 then 1 when i = 10 then 2 when i = 11 then 3 else 4 end;
    branch_no := case when employee_no <= 4 then 1 else 2 end;
    template_no := case when i = 12 then 3 else 1 end;
    start_at := case
      when i <= 8 then (local_day - (9 - i) + time '09:00') at time zone 'Europe/Istanbul'
      when i = 9 then reset_at - interval '1 hour'
      when i = 10 then reset_at - interval '2 hours'
      when i = 11 then (local_day + 1 + time '09:00') at time zone 'Europe/Istanbul'
      when i = 12 then (local_day + 2 + time '22:00') at time zone 'Europe/Istanbul'
      else (history_month + 1 + time '09:00') at time zone 'Europe/Istanbul' end;
    end_at := start_at + case when i in (9, 10, 12) then interval '8 hours' else interval '9 hours' end;
    snapshot := jsonb_build_object('name', case when i in (9, 10) then 'Canlı demo vardiyası' when i = 12 then 'Gece hazırlık' else 'Gündüz' end,
      'startTime', (start_at at time zone 'Europe/Istanbul')::time, 'endTime', (end_at at time zone 'Europe/Istanbul')::time,
      'isOvernight', (end_at at time zone 'Europe/Istanbul')::date > (start_at at time zone 'Europe/Istanbul')::date,
      'expectedBreakMinutes', 60, 'lateToleranceMinutes', 5, 'earlyDepartureToleranceMinutes', 5, 'timezone', 'Europe/Istanbul', 'ruleVersion', 1);
    -- Pre-create the exact notification deduplication key so the normal trigger
    -- remains enabled without giving fixture notifications wall-clock dates.
    insert into public.notifications (id, organization_id, recipient_user_id, notification_type, title, body, payload, deduplication_key, read_at, created_at)
    values (pg_temp.demo_uuid(17, i), org, pg_temp.demo_uuid(1, employee_no + 3), 'SHIFT_ASSIGNED', 'Vardiyanız planlandı',
      'Vardiya ayrıntılarını takvimden görebilirsiniz.', jsonb_build_object('shiftAssignmentId', pg_temp.demo_uuid(8, i)),
      'shift-assigned:' || pg_temp.demo_uuid(8, i)::text, case when i <= 8 then reset_at - interval '12 days' else null end, reset_at - interval '14 days');
    insert into public.shift_assignments (id, organization_id, employee_id, branch_id, shift_template_id, planned_local_date, planned_start_at, planned_end_at, plan_snapshot, created_by, created_at, updated_at)
    values (pg_temp.demo_uuid(8, i), org, pg_temp.demo_uuid(4, employee_no), pg_temp.demo_uuid(3, branch_no),
      case when i in (9, 10) then null else pg_temp.demo_uuid(7, template_no) end,
      (start_at at time zone 'Europe/Istanbul')::date, start_at, end_at, snapshot, owner_id, least(reset_at - interval '14 days', start_at - interval '7 days'), reset_at);
    if i in (8, 11, 12) then continue; end if;
    check_in := start_at + case when i = 2 then interval '20 minutes' else interval '0' end;
    check_out := case when i in (6, 9, 10) then null when i = 3 then end_at - interval '45 minutes' when i = 4 then end_at + interval '1 hour' else end_at end;
    break_seconds := case when i = 5 then 5400 when i in (6, 9, 10) then 0 else 3600 end;
    insert into public.attendance_sessions (id, organization_id, employee_id, branch_id, shift_assignment_id, state, check_in_at, check_out_at,
      current_break_started_at, total_break_seconds, net_work_seconds, planned_start_at, planned_end_at, plan_snapshot, is_unscheduled,
      shift_branch_mismatch, break_duration_exceeded, potential_missing_checkout, late_deviation_seconds, late_beyond_tolerance_seconds,
      early_departure_deviation_seconds, early_departure_beyond_tolerance_seconds, has_correction, adjustment_version, created_at, updated_at)
    values (pg_temp.demo_uuid(9, i), org, pg_temp.demo_uuid(4, employee_no), pg_temp.demo_uuid(3, case when i = 7 then 1 else branch_no end), pg_temp.demo_uuid(8, i),
      (case when i = 6 then 'MISSING_CHECKOUT' when i = 9 then 'WORKING' when i = 10 then 'ON_BREAK' else 'CHECKED_OUT' end)::public.attendance_state,
      check_in, check_out, case when i = 10 then reset_at - interval '10 minutes' else null end, break_seconds,
      case when check_out is null then null else extract(epoch from (check_out - check_in))::integer - break_seconds end,
      start_at, end_at, snapshot, false, i = 7, i = 5, i = 6,
      case when i = 2 then 1200 else 0 end, case when i = 2 then 900 else 0 end,
      case when i = 3 then 2700 else 0 end, case when i = 3 then 2400 else 0 end,
      i = 1, case when i = 1 then 1 else 0 end, check_in, coalesce(check_out, reset_at));
  end loop;

  -- An unplanned support shift, safely in the past for every reset clock time.
  start_at := (local_day - 10 + time '12:00') at time zone 'Europe/Istanbul';
  insert into public.attendance_sessions (id, organization_id, employee_id, branch_id, state, check_in_at, check_out_at, total_break_seconds, net_work_seconds, is_unscheduled, created_at, updated_at)
  values (pg_temp.demo_uuid(9, 11), org, pg_temp.demo_uuid(4, 8), pg_temp.demo_uuid(3, 2), 'CHECKED_OUT', start_at, start_at + interval '5 hours', 3600, 14400, true, start_at, start_at + interval '5 hours');
  j := 0;
  for row_data in select * from public.attendance_sessions where organization_id = org order by id loop
    j := j + 1;
    insert into public.attendance_events (id, organization_id, employee_id, session_id, event_type, occurred_at, branch_id, entry_point_id, idempotency_key, created_at)
    values (pg_temp.demo_uuid(10, j), org, row_data.employee_id, row_data.id, 'CHECK_IN', row_data.check_in_at + case when row_data.has_correction then interval '10 minutes' else interval '0' end,
      row_data.branch_id, case when row_data.branch_id = pg_temp.demo_uuid(3, 1) then pg_temp.demo_uuid(20, 1) else pg_temp.demo_uuid(20, 2) end,
      pg_temp.demo_uuid(10, j), row_data.check_in_at);
    if row_data.total_break_seconds > 0 or row_data.state = 'ON_BREAK' then
      start_at := coalesce(row_data.current_break_started_at, row_data.check_in_at + interval '3 hours');
      j := j + 1;
      insert into public.attendance_events (id, organization_id, employee_id, session_id, event_type, occurred_at, branch_id, idempotency_key, created_at)
      values (pg_temp.demo_uuid(10, j), org, row_data.employee_id, row_data.id, 'BREAK_START', start_at, row_data.branch_id, pg_temp.demo_uuid(10, j), start_at);
      if row_data.total_break_seconds > 0 then
        j := j + 1;
        end_at := start_at + make_interval(secs => row_data.total_break_seconds);
        insert into public.attendance_events (id, organization_id, employee_id, session_id, event_type, occurred_at, branch_id, idempotency_key, created_at)
        values (pg_temp.demo_uuid(10, j), org, row_data.employee_id, row_data.id, 'BREAK_END', end_at, row_data.branch_id, pg_temp.demo_uuid(10, j), end_at);
      end if;
    end if;
    if row_data.state in ('CHECKED_OUT', 'MISSING_CHECKOUT') then
      j := j + 1;
      end_at := coalesce(row_data.check_out_at, row_data.planned_end_at + interval '2 hours');
      insert into public.attendance_events (id, organization_id, employee_id, session_id, event_type, occurred_at, branch_id, idempotency_key, created_at)
      values (pg_temp.demo_uuid(10, j), org, row_data.employee_id, row_data.id,
        (case when row_data.state = 'CHECKED_OUT' then 'CHECK_OUT' else 'MISSING_CHECKOUT' end)::public.attendance_event_type,
        end_at, row_data.branch_id, pg_temp.demo_uuid(10, j), end_at);
    end if;
  end loop;

  for i in 1..4 loop
    insert into public.leave_requests (id, organization_id, employee_id, branch_id, leave_type, start_date, end_date, reason, status,
      submitted_by, reviewed_by, reviewed_at, review_comment, cancelled_by, cancelled_at, cancellation_reason, created_at, updated_at)
    values (pg_temp.demo_uuid(11, i), org, pg_temp.demo_uuid(4, i + 4), pg_temp.demo_uuid(3, 2), 'ANNUAL',
      local_day + (array[5, 8, 11, 12])[i], local_day + (array[6, 10, 11, 12])[i],
      'Aile ziyareti için yıllık izin talebi', (array['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'])[i]::public.leave_request_status,
      pg_temp.demo_uuid(1, i + 7), case when i = 1 then null else pg_temp.demo_uuid(1, 3) end,
      case when i = 1 then null else reset_at - interval '2 days' end, case when i = 1 then null else 'İzin planı değerlendirildi' end,
      case when i = 4 then pg_temp.demo_uuid(1, 11) else null end, case when i = 4 then reset_at - interval '1 day' else null end,
      case when i = 4 then 'Seyahat planı değişti' else null end, reset_at - interval '3 days', reset_at);
  end loop;
  for i in 1..8 loop
    insert into public.leave_balance_transactions (id, organization_id, employee_id, leave_type, amount_days, transaction_type, reason, created_by, created_at)
    values (pg_temp.demo_uuid(12, i), org, pg_temp.demo_uuid(4, i), 'ANNUAL', 14, 'MANUAL_ADJUSTMENT', 'Demo yıllık izin açılış bakiyesi', owner_id, reset_at - interval '90 days');
  end loop;
  insert into public.leave_balance_transactions (id, organization_id, employee_id, leave_type, amount_days, transaction_type, leave_request_id, reason, created_by, created_at) values
    (pg_temp.demo_uuid(12, 9), org, pg_temp.demo_uuid(4, 6), 'ANNUAL', -3, 'LEAVE_APPROVED', pg_temp.demo_uuid(11, 2), 'Onaylanan yıllık izin', pg_temp.demo_uuid(1, 3), reset_at - interval '2 days'),
    (pg_temp.demo_uuid(12, 10), org, pg_temp.demo_uuid(4, 8), 'ANNUAL', -1, 'LEAVE_APPROVED', pg_temp.demo_uuid(11, 4), 'Onaylanan yıllık izin', pg_temp.demo_uuid(1, 3), reset_at - interval '2 days'),
    (pg_temp.demo_uuid(12, 11), org, pg_temp.demo_uuid(4, 8), 'ANNUAL', 1, 'LEAVE_RESTORED', pg_temp.demo_uuid(11, 4), 'İptal edilen izin iadesi', pg_temp.demo_uuid(1, 11), reset_at - interval '1 day');

  for i in 1..3 loop
    select * into row_data from public.attendance_sessions where id = pg_temp.demo_uuid(9, case when i = 3 then 6 else i end);
    insert into public.correction_requests (id, organization_id, employee_id, request_type, attendance_session_id, requested_check_in_at, requested_check_out_at,
      reason, status, submitted_by, reviewed_by, reviewed_at, review_comment, created_at, updated_at)
    values (pg_temp.demo_uuid(13, i), org, row_data.employee_id, (case when i = 3 then 'MISSING_CHECKOUT' else 'TIME_CORRECTION' end)::public.correction_request_type,
      row_data.id, case when i <> 3 then row_data.planned_start_at else null end, case when i = 3 then row_data.planned_end_at else null end,
      case when i = 3 then 'Çıkış okutmayı unuttum' else 'Giriş kaydının kontrolünü rica ederim' end,
      (array['APPROVED', 'REJECTED', 'PENDING'])[i]::public.correction_request_status,
      pg_temp.demo_uuid(1, case when i = 3 then 9 else i + 3 end), case when i <> 3 then pg_temp.demo_uuid(1, 2) else null end,
      case when i <> 3 then row_data.planned_end_at + interval '1 day' else null end,
      case when i <> 3 then 'Kayıtlar incelendi' else null end, row_data.planned_end_at + interval '1 hour', reset_at);
    insert into public.notifications (id, organization_id, recipient_user_id, notification_type, title, body, payload, deduplication_key, read_at, created_at)
    values (pg_temp.demo_uuid(17, 100 + i), org, case when i = 3 then owner_id else pg_temp.demo_uuid(1, i + 3) end,
      (array['CORRECTION_APPROVED', 'CORRECTION_REJECTED', 'CORRECTION_SUBMITTED'])[i]::public.notification_type,
      'Düzeltme talebi', 'Devam kaydı düzeltme talebinin durumu güncellendi.', jsonb_build_object('correctionRequestId', pg_temp.demo_uuid(13, i)),
      'demo-correction:' || i, case when i = 1 then reset_at - interval '1 hour' else null end, reset_at - interval '2 hours');
  end loop;
  select * into row_data from public.attendance_sessions where id = pg_temp.demo_uuid(9, 1);
  insert into public.attendance_adjustments (id, organization_id, attendance_session_id, correction_request_id, adjustment_version,
    before_state, after_state, reason, actor_user_id, calculation_rule_version, created_at)
  values (pg_temp.demo_uuid(14, 1), org, row_data.id, pg_temp.demo_uuid(13, 1), 1,
    to_jsonb(row_data) || jsonb_build_object('check_in_at', row_data.check_in_at + interval '10 minutes', 'net_work_seconds', row_data.net_work_seconds - 600, 'has_correction', false, 'adjustment_version', 0),
    to_jsonb(row_data), 'Giriş saati yönetici incelemesiyle düzeltildi', pg_temp.demo_uuid(1, 2), 1, row_data.planned_end_at + interval '1 day');

  for i in 1..3 loop
    start_at := reset_at - case when i = 3 then interval '20 days' else interval '2 days' end;
    insert into public.announcements (id, organization_id, title, body, target_type, expires_at, created_by, published_at)
    values (pg_temp.demo_uuid(15, i), org, (array['Yeni dönem ekip duyurusu', 'Beşiktaş ekip toplantısı', 'Tamamlanan eğitim duyurusu'])[i],
      'Bu sentetik duyuru demo iş akışını göstermek için hazırlanmıştır.', case when i = 2 then 'BRANCHES'::public.announcement_target_type else 'ORGANIZATION'::public.announcement_target_type end,
      reset_at + case when i = 3 then interval '-1 day' else interval '7 days' end, owner_id, start_at);
    if i = 2 then
      insert into public.announcement_branches (announcement_id, organization_id, branch_id, created_at)
      values (pg_temp.demo_uuid(15, i), org, pg_temp.demo_uuid(3, 2), start_at);
    end if;
    for j in 1..11 loop
      if i = 2 and j not in (3, 8, 9, 10, 11) then continue; end if;
      insert into public.notifications (id, organization_id, recipient_user_id, notification_type, title, body, payload, deduplication_key, read_at, created_at)
      values (pg_temp.demo_uuid(17, i * 100 + j + 100), org, pg_temp.demo_uuid(1, j), 'ANNOUNCEMENT', 'Yeni ekip duyurusu',
        'Duyuru panosunda yeni bir mesajınız var.', jsonb_build_object('announcementId', pg_temp.demo_uuid(15, i)), 'demo-announcement:' || i || ':' || j,
        case when j % 2 = 0 then start_at + interval '1 hour' else null end, start_at);
      insert into public.announcement_recipients (id, organization_id, announcement_id, membership_id, recipient_user_id, notification_id, read_at, created_at)
      values (pg_temp.demo_uuid(16, i * 100 + j), org, pg_temp.demo_uuid(15, i), pg_temp.demo_uuid(2, j), pg_temp.demo_uuid(1, j), pg_temp.demo_uuid(17, i * 100 + j + 100),
        case when j % 2 = 0 then start_at + interval '1 hour' else null end, start_at);
    end loop;
  end loop;

  for i in 1..2 loop
    insert into public.document_types (id, organization_id, name, requires_expiry, created_by, created_at, updated_at)
    values (pg_temp.demo_uuid(18, i), org, case when i = 1 then 'Hijyen eğitimi belgesi' else 'İş sözleşmesi' end, i = 1, owner_id, reset_at - interval '90 days', reset_at);
  end loop;
  for i in 1..5 loop
    employee_no := case when i = 4 then 1 when i = 5 then 4 else i end;
    j := case when i = 1 then 2 else 1 end;
    insert into public.employee_documents (id, organization_id, employee_id, document_type_id, display_name, storage_path, mime_type, size_bytes,
      issued_on, expires_on, version, status, uploaded_by, created_at, superseded_at)
    values (pg_temp.demo_uuid(19, i), org, pg_temp.demo_uuid(4, employee_no), pg_temp.demo_uuid(18, case when i = 5 then 2 else 1 end),
      'Sentetik demo belgesi ' || i || '.pdf', org::text || '/' || pg_temp.demo_uuid(4, employee_no)::text || '/' || pg_temp.demo_uuid(19, i)::text || '/' || j,
      'application/pdf', 512, local_day - 180,
      case when i = 5 then null else local_day + (array[180, 7, -3, -30])[i] end, j,
      case when i = 4 then 'SUPERSEDED'::public.employee_document_status else 'CURRENT'::public.employee_document_status end,
      owner_id, reset_at - interval '90 days', case when i = 4 then reset_at - interval '30 days' else null end);
  end loop;

  -- Close an older first-branch report only after its source rows exist.
  insert into public.timesheet_periods (id, organization_id, branch_id, period_month, status, current_version, closed_at, closed_by, created_by, created_at, updated_at)
  values (pg_temp.demo_uuid(21, 1), org, pg_temp.demo_uuid(3, 1), history_month, 'CLOSED', 1, reset_at, owner_id, owner_id, reset_at, reset_at);
  for i in 1..4 loop
    select jsonb_build_object('employeeId', e.id, 'employeeName', e.full_name, 'employeeNumber', e.employee_number,
      'workedSeconds', coalesce(sum(a.net_work_seconds), 0), 'breakSeconds', coalesce(sum(a.total_break_seconds), 0),
      'attendedDays', count(distinct (a.check_in_at at time zone 'Europe/Istanbul')::date),
      'lateCount', count(*) filter (where a.late_beyond_tolerance_seconds > 0), 'missingCheckoutCount', 0,
      'leaveDays', jsonb_build_object('annual', 0, 'sick', 0, 'unpaid', 0, 'excuse', 0, 'other', 0), 'annualLeaveBalanceDays', 14,
      'noShowDays', 0) into report_summary
    from public.employees e left join public.attendance_sessions a on a.employee_id = e.id and a.branch_id = pg_temp.demo_uuid(3, 1)
      and (a.check_in_at at time zone 'Europe/Istanbul')::date >= history_month
      and (a.check_in_at at time zone 'Europe/Istanbul')::date < (history_month + interval '1 month')::date
    where e.id = pg_temp.demo_uuid(4, i) group by e.id;
    select report_summary || jsonb_build_object('scheduledSeconds', coalesce(sum(extract(epoch from (planned_end_at - planned_start_at))), 0),
      'scheduledDays', count(distinct planned_local_date)) into report_summary
    from public.shift_assignments where employee_id = pg_temp.demo_uuid(4, i) and branch_id = pg_temp.demo_uuid(3, 1)
      and planned_local_date >= history_month and planned_local_date < (history_month + interval '1 month')::date;
    insert into public.timesheet_snapshots (id, organization_id, period_id, version, employee_id, summary, content_hash, created_by, created_at)
    values (pg_temp.demo_uuid(22, i), org, pg_temp.demo_uuid(21, 1), 1, pg_temp.demo_uuid(4, i), report_summary,
      encode(extensions.digest(convert_to(report_summary::text, 'UTF8'), 'sha256'), 'hex'), owner_id, reset_at);
  end loop;
end;
$demo$;
