# Timesheet Period Closure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let authorized managers close a branch/month timesheet into an immutable versioned snapshot and let owners reopen it with a reason.

**Architecture:** A database RPC validates blockers and writes the period plus employee summaries atomically. Closed-period guards run in PostgreSQL on every relevant mutation, so API or client bypass is impossible. Reports read snapshots for closed periods and live calculations for open periods.

**Tech Stack:** PostgreSQL/Supabase RPC and RLS, Next.js Route Handlers, TypeScript, Zod, Vitest, pgTAP, Playwright

**Spec:** `docs/superpowers/specs/2026-10-16-operations-expansion-design.md`

## Global Constraints

- Period identity is `organization_id + branch_id + calendar month` in `Europe/Istanbul`.
- Manager can close only assigned branches; only owner can reopen.
- Missing checkout, pending correction, or pending leave blocks closure; no-show does not.
- Reopen requires a trimmed reason of at least 10 characters.
- Old snapshot versions and audit history are never deleted.

## Review Focus

- Overnight attendance crossing month-end must belong to the attendance/shift branch and local work date; Task 2 pins it.
- Concurrent close requests must create one closed version, not two; Task 2 pins row locking.
- A correction or leave approval after close must be rejected server-side; Task 3 pins all mutation guards.
- Reopen followed by re-close must retain the old snapshot and create the next version; Task 2 pins versioning.
- A manager losing branch scope must immediately lose period access; Task 1 pins RLS against current assignments.

---

### Task 1: Period, snapshot, and contract model

**Files:**
- Create: `supabase/migrations/20261016110000_timesheet_period_closure.sql`
- Create: `supabase/tests/timesheet_period_closure_test.sql`
- Create: `packages/contracts/src/timesheet.ts`
- Create: `packages/contracts/src/timesheet.test.ts`
- Modify: `packages/contracts/src/index.ts`
- Modify: `packages/contracts/src/database.types.ts`
- Modify: `packages/contracts/src/api.ts`

**Interfaces:**
- Consumes: branches, memberships, audit logs, and existing `TimesheetSummary` fields.
- Produces: `timesheet_periods`, `timesheet_snapshots`; schemas `timesheetPeriodSchema`, `closeTimesheetPeriodSchema`, `reopenTimesheetPeriodSchema`, `timesheetClosurePreviewSchema`.

- [ ] **Step 1: Write failing contract tests** for `YYYY-MM-01` period keys, branch UUID, 10-character reopen reason, period status, blockers, version, and snapshot hash.
- [ ] **Step 2: Write failing pgTAP RLS tests** for owner, assigned manager, unassigned manager, employee, and cross-tenant access.
- [ ] **Step 3: Run contract and database tests**; expect missing schemas/relations.
- [ ] **Step 4: Add tables, constraints, current-scope RLS, grants, immutable snapshot rows, and audit triggers**; snapshots use `(period_id, version, employee_id)` uniqueness.
- [ ] **Step 5: Add contracts, exports, error codes `TIMESHEET_BLOCKED` and `PERIOD_CLOSED`, and generated types**.
- [ ] **Step 6: Re-run tests and typecheck**; expect pass.
- [ ] **Step 7: Commit** with `git add supabase packages/contracts && git commit -m "feat: add timesheet period model"`.

### Task 2: Closure and reopen transactions

**Files:**
- Modify: `supabase/migrations/20261016110000_timesheet_period_closure.sql`
- Modify: `supabase/tests/timesheet_period_closure_test.sql`
- Create: `apps/web/src/lib/timesheet/service.ts`
- Create: `apps/web/src/lib/timesheet/service.test.ts`
- Create: `apps/web/src/app/api/v1/timesheet-periods/route.ts`
- Create: `apps/web/src/app/api/v1/timesheet-periods/close/route.ts`
- Create: `apps/web/src/app/api/v1/timesheet-periods/[periodId]/reopen/route.ts`

**Interfaces:**
- Consumes: `{ branchId, periodMonth }` and current authenticated database user.
- Produces: RPCs `preview_timesheet_closure`, `close_timesheet_period`, `reopen_timesheet_period`; period list/preview/close/reopen endpoints.

- [ ] **Step 1: Write failing pgTAP cases** for each blocker, no-show allowed, branch authorization, concurrent/idempotent close, Istanbul month boundary, snapshot hash, reopen authorization, and version increment.
- [ ] **Step 2: Write failing route/service tests** for Zod validation and database error mapping.
- [ ] **Step 3: Run targeted tests**; expect missing RPC/routes.
- [ ] **Step 4: Implement preview and close RPCs** with branch-period advisory/row lock, live summary calculation matching `buildTimesheetSummary`, deterministic JSON hashing, snapshot insert, then status transition in one transaction.
- [ ] **Step 5: Implement reopen RPC** owner-only, preserving snapshots and recording trimmed reason plus actor/time in period history/audit.
- [ ] **Step 6: Implement thin Route Handlers and service mappings**; never accept organization or role from request bodies.
- [ ] **Step 7: Run `pnpm db:test`, web tests, and typecheck**; expect pass.
- [ ] **Step 8: Commit** with `git add supabase apps/web/src/lib/timesheet apps/web/src/app/api/v1/timesheet-periods && git commit -m "feat: close and reopen timesheet periods"`.

### Task 3: Closed-period mutation enforcement

**Files:**
- Modify: `supabase/migrations/20261016110000_timesheet_period_closure.sql`
- Modify: `supabase/tests/timesheet_period_closure_test.sql`
- Modify: `apps/web/src/lib/workforce/employee.ts`
- Modify: `apps/web/src/lib/shift/commands.ts`
- Modify: `apps/web/src/lib/correction/service.ts`
- Modify: `apps/web/src/lib/leave/service.ts`

**Interfaces:**
- Consumes: branch and local date/month of attendance session, shift, correction target, or leave range.
- Produces: database guard raising SQLSTATE `P0001` with stable marker `PERIOD_CLOSED`; API maps it to 409.

- [ ] **Step 1: Add failing pgTAP tests** covering attendance insert/update, shift insert/update/cancel, correction approval, leave approve/cancel, and branch-assignment history changes that would affect a closed period.
- [ ] **Step 2: Run the database test**; verify prohibited mutations currently succeed.
- [ ] **Step 3: Add focused guard functions/triggers** on the affected tables; resolve month from persisted branch/date fields rather than current employee assignment.
- [ ] **Step 4: Map `PERIOD_CLOSED` consistently** in command services without exposing database text.
- [ ] **Step 5: Run all database and web tests**; expect guards to reject closed periods and allow reopened/open periods.
- [ ] **Step 6: Commit** with `git add supabase apps/web/src/lib && git commit -m "feat: protect closed timesheet periods"`.

### Task 4: Closed snapshot report selection

**Files:**
- Modify: `packages/contracts/src/report.ts`
- Modify: `apps/web/src/lib/report/service.ts`
- Create: `apps/web/src/lib/report/timesheet-source.test.ts`
- Modify: `apps/web/src/app/api/v1/reports/attendance/route.ts`
- Modify: `apps/web/src/app/api/v1/reports/timesheet/csv/route.ts`

**Interfaces:**
- Consumes: branch, date range, and period state.
- Produces: `buildTimesheetReport` result with `source: "LIVE" | "SNAPSHOT"`, period/version metadata, and existing summary rows.

- [ ] **Step 1: Write failing service tests** proving a closed full branch-month reads the latest snapshot while open or partial/multi-month queries remain live.
- [ ] **Step 2: Run the targeted test**; expect missing source selector.
- [ ] **Step 3: Extract the existing live aggregation and implement the source selector**; snapshot results must keep CSV column compatibility.
- [ ] **Step 4: Return period metadata from JSON and CSV responses** without changing historical branch attribution.
- [ ] **Step 5: Run report tests, typecheck, and build**; expect pass.
- [ ] **Step 6: Commit** with `git add packages/contracts/src/report.ts apps/web/src/lib/report apps/web/src/app/api/v1/reports && git commit -m "feat: read closed timesheet snapshots"`.

### Task 5: Timesheet closure web workflow

**Files:**
- Create: `apps/web/src/app/dashboard/reports/timesheet-period-controls.tsx`
- Modify: `apps/web/src/app/dashboard/reports/reports-view.tsx`
- Modify: `apps/web/src/app/dashboard/reports/page.tsx`
- Modify: `e2e/admin.spec.ts`
- Modify: `docs/reporting.md`

**Interfaces:**
- Consumes: period preview/status endpoints and authenticated role.
- Produces: branch/month open/closed banner, blocker list, close confirmation, owner-only reopen dialog with reason.

- [ ] **Step 1: Add failing Playwright flows** for blocker display, successful manager close, hidden manager reopen, owner reopen validation, and snapshot badge.
- [ ] **Step 2: Implement accessible controls** with explicit pending/success/error states and no optimistic closed status before the server response.
- [ ] **Step 3: Keep export controls functional** and label whether values are live or snapshot-based.
- [ ] **Step 4: Document closure semantics and recovery** in `docs/reporting.md`.
- [ ] **Step 5: Run the targeted E2E, `pnpm check`, and `pnpm db:test`**; expect pass.
- [ ] **Step 6: Commit** with `git add apps/web/src/app/dashboard/reports e2e/admin.spec.ts docs/reporting.md && git commit -m "feat(web): add timesheet closure workflow"`.

