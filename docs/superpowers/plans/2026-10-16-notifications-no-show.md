# Notifications, Shift Reminders, and No-Show Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add portable scheduled jobs, 60-minute shift reminders, manager-facing no-show alerts, and optional Expo push delivery without making push a runtime requirement.

**Architecture:** PostgreSQL remains the source of truth and creates idempotent in-app notifications. Authenticated device endpoints manage push tokens, while an internal-job worker delivers Expo pushes asynchronously; provider failure never rolls back business operations. The existing dashboard reads persisted no-show alerts scoped by RLS.

**Tech Stack:** PostgreSQL/Supabase RLS and RPC, Next.js 16 Route Handlers, TypeScript, Zod, Expo SDK 57 `expo-notifications`, Vitest, pgTAP, Playwright

**Spec:** `docs/superpowers/specs/2026-10-16-operations-expansion-design.md`

## Global Constraints

- A shift reminder is created exactly 60 minutes before a current `SCHEDULED` shift.
- Push is optional; in-app notifications must work with no Expo credentials or project ID.
- Remote push requires a development/native build; Android Expo Go must degrade without an error.
- No push payload or log may contain document names, report details, access tokens, or Expo push tokens.
- Tenant, role, employee, and branch scope come only from authenticated server-side data.
- Scheduled functions and delivery records must be idempotent.

## Review Focus

- A rescheduled or cancelled shift must not emit a reminder for its former start time; Task 3 pins this with database tests.
- Re-running the same minute must not duplicate reminders or no-show alerts; Task 3 pins the unique keys.
- A manager must never receive another branch's no-show alert; Task 1 pins RLS and recipient selection.
- Expo timeout or invalid token must not affect the in-app notification; Task 4 pins retry/disable behavior.
- Expo Go or denied permission must leave the mobile app usable with in-app notifications; Task 5 pins fallback tests.

---

### Task 1: Notification and no-show persistence

**Files:**
- Create: `supabase/migrations/20261016100000_notification_delivery_and_no_show.sql`
- Create: `supabase/tests/notification_delivery_no_show_test.sql`
- Modify: `packages/contracts/src/notification.ts`
- Modify: `packages/contracts/src/database.types.ts`

**Interfaces:**
- Consumes: existing `notifications`, `shift_assignments`, `attendance_sessions`, memberships, and branch-scope helpers.
- Produces: notification types `SHIFT_REMINDER`, `NO_SHOW`, `ANNOUNCEMENT`, `DOCUMENT_EXPIRING`; tables `push_devices`, `notification_push_deliveries`, `shift_attendance_alerts`; alert statuses `NO_SHOW_PENDING | ARRIVED_LATE | RESOLVED`.

- [ ] **Step 1: Write failing pgTAP and contract tests** for tenant isolation, self-only device mutation, manager branch scope, unique notification/device delivery, and one alert per shift.
- [ ] **Step 2: Run the tests to verify failure** with `pnpm db:test` and `pnpm --filter @workforce/contracts test`; expect missing relations/types.
- [ ] **Step 3: Add enums, tables, indexes, RLS, grants, immutable tenant keys, and audit triggers** in the migration; store Expo tokens but never expose them through general select policies.
- [ ] **Step 4: Extend `notificationTypeSchema` and generated database types** with the exact names in Interfaces.
- [ ] **Step 5: Re-run database and contract tests**; expect all new and existing tests to pass.
- [ ] **Step 6: Commit** with `git add supabase packages/contracts && git commit -m "feat: add notification delivery persistence"`.

### Task 2: Shared internal-job authentication and portable runner

**Files:**
- Create: `apps/web/src/lib/jobs/authenticate-internal-job.ts`
- Create: `apps/web/src/lib/jobs/authenticate-internal-job.test.ts`
- Create: `scripts/run-maintenance-jobs.mjs`
- Modify: `apps/web/src/app/api/internal/jobs/missing-checkouts/route.ts`
- Modify: `package.json`
- Modify: `.env.example`
- Modify: `deploy/self-host.env.example`

**Interfaces:**
- Consumes: `INTERNAL_JOB_SECRET` and an HTTP `Authorization: Bearer` header.
- Produces: `authenticateInternalJob(request: Request): void`; script calling each configured internal job once and exiting non-zero on any failed response.

- [ ] **Step 1: Write failing tests** asserting missing, unequal-length, and incorrect secrets yield `AUTH_INVALID`, while an exact secret succeeds without logging either value.
- [ ] **Step 2: Run `pnpm --filter @workforce/web test -- authenticate-internal-job.test.ts`**; expect missing module failure.
- [ ] **Step 3: Implement `authenticateInternalJob`** with constant-time comparison and refactor the missing-checkout route to use it.
- [ ] **Step 4: Add the maintenance runner and `jobs:run` script**; accept `INTERNAL_JOB_BASE_URL` and call missing-checkouts plus later plan endpoints sequentially with bounded request timeouts.
- [ ] **Step 5: Document only variable names and safe examples** in env examples; do not add real secrets.
- [ ] **Step 6: Run the targeted test and `pnpm typecheck`**; expect pass.
- [ ] **Step 7: Commit** with `git add apps/web/src/lib/jobs apps/web/src/app/api/internal scripts package.json .env.example deploy/self-host.env.example && git commit -m "feat: add portable maintenance runner"`.

### Task 3: Shift reminder and no-show detection job

**Files:**
- Modify: `supabase/migrations/20261016100000_notification_delivery_and_no_show.sql`
- Modify: `supabase/tests/notification_delivery_no_show_test.sql`
- Create: `apps/web/src/app/api/internal/jobs/shift-monitor/route.ts`
- Create: `apps/web/src/lib/jobs/shift-monitor.ts`
- Create: `apps/web/src/lib/jobs/shift-monitor.test.ts`
- Modify: `apps/web/src/lib/attendance/service.ts`

**Interfaces:**
- Consumes: current time, `SCHEDULED` shifts, snapshot late tolerance, approved overlapping leave, and linked attendance sessions.
- Produces: RPC `run_shift_monitor(p_now timestamptz) -> jsonb` returning `{ remindersCreated, noShowsCreated, alertsResolved }`; `POST /api/internal/jobs/shift-monitor`.

- [ ] **Step 1: Add failing pgTAP cases** for exactly 60-minute reminders, cancelled/rescheduled shifts, duplicate runs, approved leave suppression, manager branch recipients, late arrival transition, and inactive employees.
- [ ] **Step 2: Add failing Vitest route/service tests** for internal-job authorization and response parsing.
- [ ] **Step 3: Run targeted tests**; expect missing RPC/route failures.
- [ ] **Step 4: Implement the transactional RPC** using notification dedupe keys derived from type and shift ID; create `NO_SHOW_PENDING` only after start plus tolerance and resolve persisted alerts without deleting history.
- [ ] **Step 5: Update attendance check-in handling** so a later matching check-in moves an existing alert to `ARRIVED_LATE`; approved leave/cancellation moves it to `RESOLVED`.
- [ ] **Step 6: Implement the route and typed service wrapper** using Task 2 authentication.
- [ ] **Step 7: Run `pnpm db:test`, targeted Vitest, and `pnpm typecheck`**; expect pass.
- [ ] **Step 8: Commit** with `git add supabase apps/web/src/app/api/internal/jobs/shift-monitor apps/web/src/lib/jobs apps/web/src/lib/attendance && git commit -m "feat: monitor shift reminders and no-shows"`.

### Task 4: Optional Expo push delivery

**Files:**
- Create: `apps/web/src/lib/notification/expo-push.ts`
- Create: `apps/web/src/lib/notification/expo-push.test.ts`
- Create: `apps/web/src/app/api/internal/jobs/push-delivery/route.ts`
- Create: `apps/web/src/app/api/v1/push-devices/route.ts`
- Create: `apps/web/src/app/api/v1/push-devices/[deviceId]/route.ts`
- Modify: `packages/contracts/src/notification.ts`
- Modify: `packages/contracts/src/api.ts`

**Interfaces:**
- Consumes: undelivered notification/device pairs and optional `EXPO_ACCESS_TOKEN`.
- Produces: `sendExpoPushBatch(messages, fetchImpl): Promise<PushBatchResult>`; authenticated register/list/revoke device endpoints; internal push-delivery job.

- [ ] **Step 1: Write failing contract and adapter tests** for Expo token shape, neutral payload projection, batch success, timeout, 429/5xx retry, permanent invalid-token failure, and missing configuration.
- [ ] **Step 2: Run targeted tests**; expect missing schemas/modules.
- [ ] **Step 3: Add strict device schemas and API error mapping**; registration derives user and organization from auth and upserts only that user's token.
- [ ] **Step 4: Implement the Expo adapter with injected `fetch`**; send small batches, never log token/body, and classify transient versus permanent responses.
- [ ] **Step 5: Implement the delivery job** to claim pending rows, use bounded exponential backoff, mark invalid devices revoked, and return success when push is not configured.
- [ ] **Step 6: Run contract/web tests and typecheck**; expect pass.
- [ ] **Step 7: Commit** with `git add packages/contracts apps/web/src/lib/notification apps/web/src/app/api && git commit -m "feat: add optional Expo push delivery"`.

### Task 5: Mobile push opt-in and notification routing

**Files:**
- Modify: `apps/mobile/package.json`
- Modify: `pnpm-lock.yaml`
- Modify: `apps/mobile/app.json`
- Create: `apps/mobile/src/lib/push-notifications.ts`
- Create: `apps/mobile/src/lib/push-notifications.test.ts`
- Modify: `apps/mobile/src/features/session/NotificationsScreen.tsx`
- Modify: `apps/mobile/src/features/session/SessionScreen.tsx`
- Modify: `apps/mobile/src/lib/api.ts`

**Interfaces:**
- Consumes: Expo permission APIs, `extra.eas.projectId`, authenticated push-device API, notification payload target.
- Produces: `enablePushNotifications(): Promise<PushOptInResult>` where result is `enabled | denied | unavailable | failed`; safe in-app target routing.

- [ ] **Step 1: Write failing tests** for physical-device success, denied permission, absent project ID, Android Expo Go/unavailable API, network failure, and unknown notification target.
- [ ] **Step 2: Run the targeted mobile test**; expect missing module failure.
- [ ] **Step 3: Install compatible packages with `pnpm --filter @workforce/mobile exec expo install expo-notifications expo-device expo-constants`** and configure the notifications plugin without credentials in source control.
- [ ] **Step 4: Implement opt-in only from the notification screen**; request permission after the user's tap, fetch the token with explicit project ID, register it, and show an in-app-only explanation for every fallback state.
- [ ] **Step 5: Add response routing** for shift, leave, announcement, and document targets; unknown or unauthorized targets open the notification list.
- [ ] **Step 6: Run mobile tests, lint, typecheck, and Expo Android/iOS export**; expect pass, with no Expo Go crash.
- [ ] **Step 7: Commit** with `git add apps/mobile pnpm-lock.yaml && git commit -m "feat(mobile): add optional push opt-in"`.

### Task 6: Dashboard no-show queue and operator documentation

**Files:**
- Create: `apps/web/src/lib/dashboard/no-show-alerts.ts`
- Create: `apps/web/src/lib/dashboard/no-show-alerts.test.ts`
- Create: `apps/web/src/components/dashboard/no-show-alert-list.tsx`
- Modify: `apps/web/src/app/dashboard/page.tsx`
- Modify: `e2e/admin.spec.ts`
- Modify: `docs/self-hosting.md`
- Modify: `README.md`

**Interfaces:**
- Consumes: RLS-scoped `NO_SHOW_PENDING` rows.
- Produces: dashboard “Giriş beklenenler” list with employee, branch, planned time, delay, and schedule link.

- [ ] **Step 1: Write failing formatter/service tests** for empty state, Istanbul delay calculation, and inaccessible employee/branch fallback labels.
- [ ] **Step 2: Add a failing Playwright assertion** that owner sees the queue and manager sees only an assigned branch.
- [ ] **Step 3: Implement the focused query and component** below the existing live-operation metrics; do not derive alerts ad hoc from current employee branch.
- [ ] **Step 4: Document one-minute Task Scheduler/Docker worker setup**, push-disabled behavior, Expo build requirement, and secret generation without committing a value.
- [ ] **Step 5: Run targeted tests, `pnpm e2e --grep "Giriş beklenenler"`, and `pnpm check`**; expect pass.
- [ ] **Step 6: Commit** with `git add apps/web e2e docs/self-hosting.md README.md && git commit -m "feat(web): surface no-show alerts"`.

