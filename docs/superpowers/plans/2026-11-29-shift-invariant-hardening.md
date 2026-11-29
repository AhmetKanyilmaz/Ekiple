# Shift Invariant Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep automatic support assignments valid through overnight shift checkout and prevent cancellation after attendance has started.

**Architecture:** Add a forward-only PostgreSQL migration that replaces the existing shift command functions and strengthens the shift update trigger. Pin both invariants with pgTAP tests, then expose the started-shift rejection as the existing HTTP 409 `CONFLICT` response and align the shift rules document.

**Tech Stack:** PostgreSQL 17, Supabase migrations/RPC/RLS, pgTAP, Next.js route handlers, TypeScript/Vitest.

**Spec:** `docs/superpowers/specs/2026-11-29-shift-invariant-hardening-design.md`

## Global Constraints

- Add a forward-only migration; do not edit published migrations.
- Preserve every existing `create_shift_assignment` and `cancel_shift_assignment` signature and grant.
- Do not alter manually-created branch assignments or introduce an override path.
- Preserve unrelated dirty-worktree changes.

## Review Focus

- A same-day cross-branch shift must still create a one-day SUPPORT assignment.
- An overnight cross-branch shift must end its SUPPORT assignment on the next local date.
- A shift with any linked attendance session must reject RPC cancellation.
- A direct `SCHEDULED` to `CANCELLED` update with linked attendance must also be rejected by the trigger.
- A scheduled shift without attendance must remain cancellable and must continue allowing a replacement time range.

---

### Task 1: Pin the two broken database invariants

**Files:**
- Modify: `supabase/tests/shift_planning_test.sql`

**Interfaces:**
- Consumes: existing `public.create_shift_assignment(...)` and `public.cancel_shift_assignment(uuid)` RPCs.
- Produces: failing pgTAP coverage for overnight SUPPORT dates and started-shift cancellation.

- [ ] **Step 1: Add failing overnight SUPPORT coverage**

Increase the test plan count and create a cross-branch ad hoc shift for employee F2 on `2026-09-25` from `22:00` to `06:00` with `p_create_support_assignment = true`. Assert the generated SUPPORT assignment has `start_date = '2026-09-25'` and `end_date = '2026-09-26'`.

- [ ] **Step 2: Add failing started-shift cancellation coverage**

Insert an `attendance_sessions` row referencing that overnight shift, then assert `public.cancel_shift_assignment(shift_id)` throws SQLSTATE `23514` with message `shift with attendance cannot be cancelled`.

- [ ] **Step 3: Prove the trigger protects non-RPC writes**

Assert a direct update from `SCHEDULED` to `CANCELLED` for the same referenced shift throws the same SQLSTATE/message, while the existing cancellation test for a shift without attendance continues to live.

- [ ] **Step 4: Run the focused test and verify RED**

Run: `pnpm exec supabase test db supabase/tests/shift_planning_test.sql`

Expected: the overnight end-date assertion and attendance-linked cancellation assertions fail against the current schema.

### Task 2: Enforce the invariants in a forward-only migration

**Files:**
- Create: `supabase/migrations/20261129193000_shift_invariant_hardening.sql`

**Interfaces:**
- Consumes: existing shift/attendance tables, `private.validate_shift_assignment_update()`, `public.create_shift_assignment(...)`, and `public.cancel_shift_assignment(uuid)`.
- Produces: the same public RPC signatures with hardened behavior and trigger-level cancellation protection.

- [ ] **Step 1: Replace `public.create_shift_assignment(...)`**

Preserve its exact signature and behavior, but compute `target_start_at` and `target_end_at` before creating a missing SUPPORT assignment. Set the automatic assignment `end_date` to `(target_end_at at time zone 'Europe/Istanbul')::date`; keep `start_date = p_planned_local_date`.

- [ ] **Step 2: Replace `private.validate_shift_assignment_update()`**

Preserve existing immutable-field and cancelled-reopen guards. Before accepting `SCHEDULED` to `CANCELLED`, reject when `exists (select 1 from public.attendance_sessions where shift_assignment_id = old.id)` using SQLSTATE `23514` and message `shift with attendance cannot be cancelled`.

- [ ] **Step 3: Replace `public.cancel_shift_assignment(uuid)`**

Lock the scheduled shift row with `FOR UPDATE`, preserve authorization checks, and perform the same attendance existence check before updating status. Raise SQLSTATE `23514` with the exact message above.

- [ ] **Step 4: Preserve execution grants**

Revoke from `public` and grant the two public RPC signatures to `authenticated`, matching the existing migration contract.

- [ ] **Step 5: Run the focused test and verify GREEN**

Run: `pnpm exec supabase db reset && pnpm exec supabase test db supabase/tests/shift_planning_test.sql`

Expected: all assertions pass, including the existing same-day cancellation/replacement cases.

### Task 3: Map the cancellation conflict and align documentation

**Files:**
- Modify: `apps/web/src/lib/workforce/employee.ts`
- Modify: `apps/web/src/lib/workforce/employee.test.ts` if created, otherwise add a focused mapper test near the existing workforce tests
- Modify: `docs/shift-rules.md`

**Interfaces:**
- Consumes: database error `{ code: "23514", message: "shift with attendance cannot be cancelled" }`.
- Produces: `ApiProblem("CONFLICT", 409)` for the DELETE shift route.

- [ ] **Step 1: Write a failing mapper test**

Assert `mapWorkforceCommandError({ code: "23514", message: "shift with attendance cannot be cancelled" })` returns an API problem with `code = "CONFLICT"` and `status = 409`; retain generic `23514` mapping to `INVALID_REQUEST`/400.

- [ ] **Step 2: Run the mapper test and verify RED**

Run the focused Vitest file for the mapper.

Expected: the new case currently maps to `INVALID_REQUEST`/400.

- [ ] **Step 3: Implement the narrow mapping**

Add the exact message check before the generic `23514` branch in `mapWorkforceCommandError`.

- [ ] **Step 4: Update shift rules**

Clarify that automatic support assignments span the shift's local start and end dates, and that both RPC and trigger enforcement reject cancellation once any attendance session references the shift.

- [ ] **Step 5: Run focused web checks**

Run: `pnpm --filter @workforce/web test -- <mapper-test-file> && pnpm --filter @workforce/web typecheck`

Expected: focused tests and typecheck pass.

### Task 4: Full verification

**Files:**
- Verify only; no planned file changes.

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces: release evidence for database and application compatibility.

- [ ] **Step 1: Run all database tests**

Run: `pnpm db:test`

Expected: every pgTAP file passes.

- [ ] **Step 2: Run the repository quality gate**

Run: `pnpm check`

Expected: format, lint, typecheck, unit tests, and production build pass.

- [ ] **Step 3: Inspect the final diff**

Confirm only the design, plan, new migration, focused tests, mapper, and shift documentation belong to this change; preserve all pre-existing user changes.
