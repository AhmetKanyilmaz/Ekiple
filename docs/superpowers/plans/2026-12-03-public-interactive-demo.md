# Public Interactive Demo Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a separate, mutable Ekiple demo with realistic café-chain data, shared OWNER access, hourly safe reset, and no demo data in normal installations.

**Architecture:** Keep the public demo in a dedicated Supabase project and web deployment selected by `DEMO_MODE=true`. Reset it through a guarded GitHub Actions workflow that rebuilds database state, reconciles Auth through the Admin API, and reconciles Storage through the Storage API; normal installs run migrations with an empty default seed.

**Tech Stack:** Supabase/PostgreSQL/pgTAP, Node.js 22, TypeScript, Next.js 16, Vitest, Playwright, GitHub Actions

**Spec:** `docs/superpowers/specs/2026-12-03-public-interactive-demo-design.md`

## Global Constraints

- The demo project, URL, keys, password, database URL, and reset secrets must be different from every production/self-host installation.
- The normal `supabase/seed.sql` must create no organization, Auth user, branch, employee, or demo record.
- Demo records must be synthetic, time-relative, and isolated to one `Demo Kafe Zinciri` organization.
- Shared demo OWNER mutations remain enabled; infrastructure/account takeover operations and real outbound delivery remain disabled.
- Reset frequency is hourly, reset jobs are serialized, and the job must fail closed unless the target equals the dedicated demo project ref.
- Auth and Storage cleanup must use their service APIs; Storage object deletion must not be performed with SQL.

## Review Focus

- An unset, malformed, or production project ref must stop before any remote reset command runs; Task 3 tests all three cases.
- A reset interrupted between database, Auth, and Storage phases must be safely rerunnable; Tasks 2 and 3 test idempotency and phase resume.
- Dates around midnight in `Europe/Istanbul` must still populate today/upcoming/overnight scenarios; Task 2 tests a fixed reset timestamp near midnight.
- Direct registration or outbound delivery attempts in demo mode must fail server-side, not merely disappear from the UI; Task 4 tests route guards.
- A temporary backend outage during reset must show maintenance copy rather than a blank/error disclosure; Task 5 tests the fallback state.

---

### Task 1: Make Normal Database Resets Clean

**Files:**
- Modify: `supabase/seed.sql`
- Create: `supabase/tests/clean_install_test.sql`
- Modify: `package.json`
- Modify: `docs/development-environment.md`

**Interfaces:**
- Consumes: existing migrations and `pnpm db:reset`.
- Produces: `pnpm db:verify-clean`, which proves the default reset contains zero tenant/demo rows.

- [ ] **Step 1: Write `supabase/tests/clean_install_test.sql`**

Use pgTAP assertions that `auth.users`, `public.organizations`, `public.organization_memberships`, `public.branches`, and `public.employees` each contain zero rows immediately after a default reset.

- [ ] **Step 2: Run the clean-install test and verify it fails against the current demo seed**

Run: `pnpm db:reset && pnpm exec supabase test db supabase/tests/clean_install_test.sql`

Expected: FAIL because the current seed creates demo users and tenant data.

- [ ] **Step 3: Replace `supabase/seed.sql` with an explicit no-data production/default seed**

Keep only comments explaining that demo fixtures live under `supabase/demo/`; do not move credentials or inserts into migrations.

- [ ] **Step 4: Add the `db:verify-clean` script and update local-development documentation**

Add `"db:verify-clean": "supabase test db supabase/tests/clean_install_test.sql"` and document that optional demo data is no longer loaded by `pnpm db:reset`.

- [ ] **Step 5: Verify the clean reset**

Run: `pnpm db:reset && pnpm db:verify-clean`

Expected: all pgTAP assertions PASS.

- [ ] **Step 6: Commit**

```bash
git add supabase/seed.sql supabase/tests/clean_install_test.sql package.json docs/development-environment.md
git commit -m "test: keep normal database resets clean"
```

### Task 2: Build the Time-Relative Demo Dataset

**Files:**
- Create: `supabase/demo/seed.sql`
- Create: `supabase/demo/verify.sql`
- Create: `supabase/tests/demo_seed_test.sql`
- Create: `scripts/demo/load-seed.mjs`
- Create: `scripts/demo/load-seed.test.mjs`
- Modify: `package.json`

**Interfaces:**
- Consumes: fully migrated database, `DEMO_DATABASE_URL`, and known UUIDs declared in `supabase/demo/seed.sql`.
- Produces: `loadDemoSeed({ databaseUrl, resetAt }): Promise<void>` and `pnpm demo:seed`; the loader executes the seed in a transaction with `app.demo_reset_at` set to the supplied ISO timestamp.

- [ ] **Step 1: Write loader tests**

In `scripts/demo/load-seed.test.mjs`, assert that `loadDemoSeed` rejects a non-PostgreSQL URL, passes `ON_ERROR_STOP=1`, starts a transaction, sets `app.demo_reset_at`, and can be invoked twice with the same timestamp without duplicate-key failure.

- [ ] **Step 2: Run the loader test and verify it fails**

Run: `node --test scripts/demo/load-seed.test.mjs`

Expected: FAIL because `loadDemoSeed` does not exist.

- [ ] **Step 3: Implement the loader and package script**

Export `loadDemoSeed({ databaseUrl, resetAt, spawnImpl? }: { databaseUrl: string; resetAt: string; spawnImpl?: typeof spawn }): Promise<void>` and add `"demo:seed": "node scripts/demo/load-seed.mjs"`.

- [ ] **Step 4: Write the demo seed and verification SQL**

Create stable UUID constants and fixtures for one owner, two branches (Kadıköy/Beşiktaş), managers, employees, cross-branch assignments, day/overnight templates, past/current/future shifts, attendance anomaly categories, leave states/balances, corrections, announcements/read states, employee documents, notifications, QR entry points, and report history. Derive every relative timestamp from `current_setting('app.demo_reset_at')::timestamptz` in `Europe/Istanbul`; mark Auth users with `raw_app_meta_data.demo_managed=true` and use `.invalid` addresses.

- [ ] **Step 5: Write pgTAP coverage for fixture shape and midnight behavior**

`demo_seed_test.sql` must assert exact organization/branch counts, minimum counts for each showcase category, one multi-branch manager, at least one overnight shift crossing dates, no non-synthetic email domain, and invariant validity when reset time is `2026-12-03T20:59:00Z`.

- [ ] **Step 6: Run demo seed verification twice**

Run: `pnpm db:reset && $env:DEMO_DATABASE_URL='<local-db-url>'; $env:DEMO_RESET_AT='2026-12-03T20:59:00Z'; pnpm demo:seed; pnpm demo:seed; pnpm exec supabase test db supabase/tests/demo_seed_test.sql`

Expected: both loads succeed and every pgTAP assertion PASS.

- [ ] **Step 7: Commit**

```bash
git add supabase/demo scripts/demo package.json
git commit -m "feat: add realistic public demo fixtures"
```

### Task 3: Implement Guarded Auth, Storage, and Reset Orchestration

**Files:**
- Create: `scripts/demo/config.mjs`
- Create: `scripts/demo/config.test.mjs`
- Create: `scripts/demo/reconcile-auth.mjs`
- Create: `scripts/demo/reconcile-auth.test.mjs`
- Create: `scripts/demo/reconcile-storage.mjs`
- Create: `scripts/demo/reconcile-storage.test.mjs`
- Create: `scripts/demo/reset.mjs`
- Create: `scripts/demo/reset.test.mjs`
- Create: `supabase/demo/assets/sample-leave-document.pdf`
- Create: `supabase/demo/assets/sample-employee-document.pdf`
- Modify: `package.json`

**Interfaces:**
- Consumes: `DEMO_PROJECT_REF`, `EXPECTED_DEMO_PROJECT_REF`, `DEMO_DATABASE_URL`, `DEMO_SUPABASE_URL`, `DEMO_SERVICE_ROLE_KEY`, `DEMO_OWNER_EMAIL`, and `DEMO_OWNER_PASSWORD`.
- Produces: `readDemoResetConfig(env): DemoResetConfig`, `reconcileDemoAuth(config): Promise<void>`, `reconcileDemoStorage(config): Promise<void>`, and `resetDemo(config, deps): Promise<void>`.

- [ ] **Step 1: Write config and destructive-target guard tests**

Assert rejection for missing values, unequal project refs, a project ref equal to `PRODUCTION_PROJECT_REF`, non-HTTPS Supabase URLs, and owner email outside `.invalid`; assert acceptance only when both explicit demo refs match.

- [ ] **Step 2: Run config tests and verify they fail**

Run: `node --test scripts/demo/config.test.mjs`

Expected: FAIL because the config parser does not exist.

- [ ] **Step 3: Implement `readDemoResetConfig`**

Return an immutable config object only after the target guard passes; redact password, database URL, and service-role key from every thrown/logged value.

- [ ] **Step 4: Write Auth reconciliation tests**

With a fake Admin client, assert that known demo users are created or updated to fixed IDs/metadata/passwords, extra users tagged `demo_managed=true` are removed, unrelated untagged users cause the job to fail closed, and rerunning reaches the same result.

- [ ] **Step 5: Implement `reconcileDemoAuth(config, client?)`**

Use Supabase Auth Admin methods only; never expose the service-role key to browser code or print credentials.

- [ ] **Step 6: Write and implement Storage reconciliation tests**

Define `reconcileDemoStorage(config, client?)` to list/remove only objects below `demo/`, recreate the required private buckets if absent, upload the two fixtures with deterministic paths/content types, reject any object path escaping `demo/`, and remain idempotent.

- [ ] **Step 7: Write reset phase-order and resume tests**

Assert `resetDemo` performs: target guard → remote schema reset → Auth reconcile → transactional demo seed → Storage reconcile → `verify.sql`; if any phase fails, later phases do not run, and a complete rerun is allowed.

- [ ] **Step 8: Implement reset orchestration and scripts**

Invoke `supabase db reset --remote --yes --linked --sql-paths supabase/migrations/*.sql` without the normal seed, then call the three API/seed phases. Add `demo:reset`, `demo:verify`, and `demo:test` scripts.

- [ ] **Step 9: Verify orchestration unit tests**

Run: `pnpm demo:test`

Expected: all Node tests PASS without contacting a remote project.

- [ ] **Step 10: Commit**

```bash
git add scripts/demo supabase/demo package.json
git commit -m "feat: add guarded hourly demo reset"
```

### Task 4: Enforce Demo-Mode Server Safeguards

**Files:**
- Modify: `apps/web/src/lib/env/server.ts`
- Create: `apps/web/src/lib/demo/policy.ts`
- Create: `apps/web/src/lib/demo/policy.test.ts`
- Modify: `apps/web/src/app/register/page.tsx`
- Modify: `apps/web/src/app/api/v1/organizations/bootstrap/route.ts`
- Modify: `apps/web/src/lib/notification/push-delivery.ts`
- Modify: `apps/web/src/app/api/v1/employees/[employeeId]/invite/route.ts`
- Create: `apps/web/src/app/api/v1/demo/status/route.ts`
- Create: `apps/web/src/app/api/v1/demo/status/route.test.ts`
- Create: `deploy/demo/auth-gateway.mjs`
- Create: `deploy/demo/auth-gateway.test.mjs`
- Create: `deploy/demo/wrangler.toml.example`

**Interfaces:**
- Consumes: `DEMO_MODE`, `DEMO_OWNER_USER_ID`, and request/actor information.
- Produces: `getDemoPolicy(): DemoPolicy`, `assertDemoOperationAllowed(operation, actor): void`, `handleDemoAuthGateway(request, upstream): Promise<Response>`, and `GET /api/v1/demo/status` returning `{ enabled, shared, resetsAt }`.

- [ ] **Step 1: Write policy tests**

Cover normal mode pass-through; demo rejection of owner credential/account deletion, last-owner removal, organization deletion, registration/bootstrap, external employee invite delivery, and push delivery; allow employee/branch/manager/shift/leave/correction/document/announcement/QR/report mutations.

- [ ] **Step 2: Run the tests and verify they fail**

Run: `pnpm --filter @workforce/web test -- src/lib/demo/policy.test.ts`

Expected: FAIL because `getDemoPolicy` and `assertDemoOperationAllowed` do not exist.

- [ ] **Step 3: Implement the policy module and typed server environment**

Define `DemoOperation` as the explicit union exercised by the tests. `DEMO_MODE` defaults to `false`; require `DEMO_OWNER_USER_ID` only when true.

- [ ] **Step 4: Apply guards at server boundaries**

Return 404 from `/register` and `REGISTRATION_DISABLED` from organization bootstrap in demo mode. Suppress real push/invite delivery while preserving in-app records and `.invalid` synthetic activation flows.

- [ ] **Step 5: Protect the shared owner at the Auth edge**

Write gateway tests proving that public signup and `PUT`/`DELETE /auth/v1/user` return 403, including direct requests outside the UI; allow token refresh/login/logout and required read-only Auth traffic. Implement a demo-only edge proxy to the dedicated Supabase Auth origin, remove upstream/admin headers from responses, and configure the demo browser client to use this protected public Auth origin. The upstream Supabase project URL/service key remain server/CI-only.

- [ ] **Step 6: Implement and test the status endpoint**

Compute `resetsAt` as the next UTC hour and expose no project ref, secrets, user IDs, or credentials.

- [ ] **Step 7: Run focused web and gateway tests**

Run: `pnpm --filter @workforce/web test -- src/lib/demo/policy.test.ts src/app/api/v1/demo/status/route.test.ts && node --test deploy/demo/auth-gateway.test.mjs`

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add apps/web/src/lib/env/server.ts apps/web/src/lib/demo apps/web/src/app/register apps/web/src/app/api/v1/organizations/bootstrap apps/web/src/app/api/v1/demo apps/web/src/lib/notification/push-delivery.ts apps/web/src/app/api/v1/employees deploy/demo
git commit -m "feat: protect shared demo infrastructure"
```

### Task 5: Add Demo Banner and Reset-Maintenance Experience

**Files:**
- Create: `apps/web/src/components/demo/demo-banner.tsx`
- Create: `apps/web/src/components/demo/demo-banner.test.tsx`
- Modify: `apps/web/src/app/layout.tsx`
- Create: `apps/web/src/app/demo-unavailable.tsx`
- Modify: `apps/web/src/app/global-error.tsx` (create if absent)
- Create: `e2e/demo-mode.spec.ts`

**Interfaces:**
- Consumes: `GET /api/v1/demo/status`.
- Produces: a persistent demo banner showing shared-account, synthetic-data, and next-reset messages; a reset/outage fallback with retry.

- [ ] **Step 1: Write component tests**

Assert the banner is absent in normal mode; in demo mode it says data is shared, temporary, must not contain real personal data, and shows the next reset time. Assert failed status/backend requests render “Demo yenileniyor” and a retry action without raw error text.

- [ ] **Step 2: Run tests and verify they fail**

Run: `pnpm --filter @workforce/web test -- src/components/demo/demo-banner.test.tsx`

Expected: FAIL because the component does not exist.

- [ ] **Step 3: Implement the banner and fallback**

Render the banner from the root layout so it remains visible across dashboard pages; keep copy in Turkish and accessible with `role="status"`.

- [ ] **Step 4: Write demo-mode E2E coverage**

Test banner visibility, `/register` refusal, shared OWNER login, employee creation, manager assignment, and shift creation against the seeded demo organization; use unique labels and rely on reset cleanup.

- [ ] **Step 5: Run component and local E2E tests**

Run: `pnpm --filter @workforce/web test -- src/components/demo/demo-banner.test.tsx && pnpm e2e -- --grep "demo mode"`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/components/demo apps/web/src/app e2e/demo-mode.spec.ts
git commit -m "feat: explain shared demo reset behavior"
```

### Task 6: Schedule and Verify the Remote Demo Reset

**Files:**
- Create: `.github/workflows/demo-reset.yml`
- Modify: `.github/workflows/ci.yml`
- Create: `docs/demo-operations.md`

**Interfaces:**
- Consumes: GitHub Environment `public-demo` secrets used by Task 3.
- Produces: hourly and manual reset workflow with concurrency group `public-demo-reset` and a CI job that never uses remote secrets.

- [ ] **Step 1: Add a workflow-structure test to `scripts/demo/reset.test.mjs`**

Parse `.github/workflows/demo-reset.yml` and assert hourly cron, `workflow_dispatch`, environment `public-demo`, `concurrency.cancel-in-progress=false`, least-privilege permissions, and invocation of `pnpm demo:reset` followed by `pnpm demo:verify`.

- [ ] **Step 2: Run the test and verify it fails**

Run: `node --test scripts/demo/reset.test.mjs`

Expected: FAIL because the workflow is absent.

- [ ] **Step 3: Create the reset workflow**

Pin action versions, install Node/pnpm/Supabase CLI dependencies, map only environment-scoped secrets, serialize runs, retain redacted logs, and upload no database/auth dumps.

- [ ] **Step 4: Add local demo tests to CI and write the operator runbook**

Document initial project linking, required GitHub Environment protection/secrets, first manual reset, rollback/disable procedure, credential rotation, failed reset recovery, and verification checklist.

- [ ] **Step 5: Verify workflow and full quality gates**

Run: `pnpm demo:test && pnpm check && pnpm db:test`

Expected: all commands PASS.

- [ ] **Step 6: Commit**

```bash
git add .github/workflows scripts/demo/reset.test.mjs docs/demo-operations.md
git commit -m "ci: schedule protected public demo resets"
```

### Task 7: Publish the Demo Entry Point in Documentation

**Files:**
- Modify: `README.md`
- Modify: `docs/README.md`
- Modify: `docs/self-hosting.md`
- Modify: `.env.example`
- Modify: `apps/web/.env.example`

**Interfaces:**
- Consumes: deployed demo URL and shared credentials chosen during deployment.
- Produces: a README “Canlı Demo” entry point and an unambiguous separation between demo and clean self-host installation.

- [ ] **Step 1: Add documentation assertions to `scripts/demo/reset.test.mjs`**

Assert README contains the demo URL, demo owner email, hourly-reset warning, synthetic-data warning, and direct links to the Windows ZIP/APK release section; assert self-host docs do not instruct users to load `supabase/demo/seed.sql` by default.

- [ ] **Step 2: Update documentation and environment examples**

Add `DEMO_MODE=false` defaults, document deployment-only variables without values, remove default demo credentials from normal setup, and insert deployment placeholders only where the final URL/credentials are not yet available.

- [ ] **Step 3: Run documentation and formatting checks**

Run: `node --test scripts/demo/reset.test.mjs && pnpm format:check`

Expected: PASS after real deployment values replace required placeholders.

- [ ] **Step 4: Commit**

```bash
git add README.md docs .env.example apps/web/.env.example scripts/demo/reset.test.mjs
git commit -m "docs: publish the interactive demo"
```

### Task 8: Final Demo Acceptance Gate

**Files:**
- Modify: `docs/demo-operations.md`

**Interfaces:**
- Consumes: Tasks 1–7 and the dedicated deployed demo environment.
- Produces: recorded acceptance evidence and a go/no-go decision.

- [ ] **Step 1: Run local gates from a clean database**

Run: `pnpm db:reset && pnpm db:verify-clean && pnpm db:test && pnpm demo:test && pnpm check && pnpm e2e`

Expected: all commands PASS and the default database remains empty of tenant/demo records.

- [ ] **Step 2: Run one protected manual remote reset**

Trigger `demo-reset.yml` through `workflow_dispatch` in the `public-demo` environment.

Expected: database, Auth, seed, Storage, and verification phases succeed; a second manual run produces the same verified state.

- [ ] **Step 3: Perform remote OWNER smoke tests**

Verify login, employee add, manager assignment, shift add, leave/correction/document/announcement/QR/report views, registration refusal, outbound-delivery suppression, banner reset time, and maintenance fallback.

- [ ] **Step 4: Record results and commit**

```bash
git add docs/demo-operations.md
git commit -m "docs: record public demo acceptance"
```
