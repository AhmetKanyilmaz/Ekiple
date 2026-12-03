# Operations Center Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a manager-facing Operations Center that unifies existing workforce exceptions into one prioritized queue and makes web notifications safely actionable.

**Architecture:** Keep PostgreSQL source tables and existing RLS as the source of truth; do not introduce a second incident state machine. A server loader reads authorized exception rows, a pure domain module normalizes and prioritizes them, and a client view filters the resulting queue. Notification destinations are derived through a fixed allowlist instead of trusting URLs from payloads.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Supabase JS/RLS, Vitest, Playwright

**Spec:** `docs/superpowers/specs/2026-12-03-operations-center-design.md`

## Global Constraints

- Owner and manager can use the Operations Center; employee cannot access it.
- Organization and branch scope come only from the authenticated Supabase client and existing RLS.
- No new incident table, workflow status, mutation endpoint, or dependency is introduced.
- Notification payload URLs are never navigated directly; only fixed dashboard destinations are allowed.
- Existing notification, no-show, attendance, leave, correction, and timesheet behavior must not change.
- Existing uncommitted visual-system work in the main worktree must be preserved.

## Review Focus

- One attendance session can match multiple anomaly flags; the queue must emit one item per actionable category with stable, distinct IDs (Task 1 tests).
- Malformed timestamps must not break sorting or rendering; they sort after valid equally severe items (Task 1 tests).
- Unknown notification targets or attacker-controlled URL fields must keep the user on the notification list (Task 2 tests).
- Empty categories and branch filters must show an intentional empty state without changing the full queue (Task 3 tests).
- Employee navigation and direct route access must not expose operational data (Tasks 3 and 4 tests).

---

### Task 1: Normalize and prioritize operation items

**Files:**
- Create: `apps/web/src/lib/operations/items.ts`
- Create: `apps/web/src/lib/operations/items.test.ts`

**Interfaces:**
- Consumes: authorized rows for no-show alerts, attendance anomalies, pending correction requests, pending leave requests, plus employee/branch name maps.
- Produces: `OperationItem`, `OperationCategory`, `OperationSeverity`, `buildOperationItems(input)`, `sortOperationItems(items)`, `filterOperationItems(items, filters)`, and `summarizeOperationItems(items)`.

- [ ] **Step 1: Write failing normalization tests** asserting the six categories, stable IDs such as `MISSING_CHECKOUT:<session-id>`, correct existing-screen hrefs, one item for each flag on a multi-anomaly session, and fallback employee/branch labels.
- [ ] **Step 2: Run `pnpm --filter @workforce/web test -- src/lib/operations/items.test.ts`** and verify failure because the module does not exist.
- [ ] **Step 3: Implement the exact exported types and pure functions**; severity order is `critical`, `warning`, `info`, then valid oldest `occurredAt`, then stable ID. Invalid dates sort last within the same severity.
- [ ] **Step 4: Add filter and summary tests** for `ALL`, category, branch, empty results, and category/severity counts.
- [ ] **Step 5: Re-run the targeted test** and verify all operation-item tests pass.
- [ ] **Step 6: Commit** `items.ts` and `items.test.ts` with `feat: model operational work queue`.

### Task 2: Resolve safe web notification destinations

**Files:**
- Create: `apps/web/src/lib/notification/destination.ts`
- Create: `apps/web/src/lib/notification/destination.test.ts`
- Modify: `apps/web/src/app/dashboard/notifications/notification-list.tsx`

**Interfaces:**
- Consumes: `Notification["notificationType"]` and unknown payload.
- Produces: `resolveWebNotificationDestination(type, payload): string | null` returning only `/dashboard/operations`, `/dashboard/schedule`, `/dashboard/corrections`, `/dashboard/leaves`, `/dashboard/announcements`, or `/dashboard/documents`.

- [ ] **Step 1: Write failing resolver tests** for shift/no-show, correction, leave, announcement, and document payloads; assert unknown payloads and `{ url: "https://attacker.example" }` return `null`.
- [ ] **Step 2: Run `pnpm --filter @workforce/web test -- src/lib/notification/destination.test.ts`** and verify failure because the resolver is absent.
- [ ] **Step 3: Implement the allowlisted resolver** using notification type and required identifier shape; do not concatenate identifiers into paths that do not already support detail routes.
- [ ] **Step 4: Update `NotificationList`** so a row awaits the existing mark-read request, refreshes unread state, and pushes the resolved destination when non-null; failed mark-read still leaves the list usable.
- [ ] **Step 5: Re-run both notification resolver and existing notification-related web tests** and verify they pass.
- [ ] **Step 6: Commit** the resolver, tests, and list change with `feat: make web notifications actionable`.

### Task 3: Load and display the Operations Center

**Files:**
- Create: `apps/web/src/lib/operations/load.ts`
- Create: `apps/web/src/app/dashboard/operations/page.tsx`
- Create: `apps/web/src/app/dashboard/operations/operations-view.tsx`
- Create: `apps/web/src/app/dashboard/operations/operations-view.test.ts`

**Interfaces:**
- Consumes: the authenticated, RLS-scoped Supabase client; `buildOperationItems`, `filterOperationItems`, and `summarizeOperationItems` from Task 1.
- Produces: `loadOperationItems(supabase): Promise<OperationItem[]>` and an owner/manager page with severity, category, and branch filters.

- [ ] **Step 1: Write failing view-model tests** for category options, branch options, query-state normalization, empty filtered results, and count summaries.
- [ ] **Step 2: Run `pnpm --filter @workforce/web test -- src/app/dashboard/operations/operations-view.test.ts`** and verify the missing module failure.
- [ ] **Step 3: Implement `loadOperationItems`** with parallel RLS-scoped reads from `shift_attendance_alerts`, `attendance_sessions`, `correction_requests`, `leave_requests`, `employees`, `branches`, and required shift start timestamps; select only open/actionable rows and fields.
- [ ] **Step 4: Implement the server page** using `loadAuthorizationContext` and `loadAuthorizationRequest`; redirect employee users to `/dashboard`, surface query failures as `Operasyon merkezi yüklenemedi`, and pass normalized rows to the client view.
- [ ] **Step 5: Implement the responsive client view** with metric strip, category/severity/branch controls, sorted cards, accessible labels, existing-screen `İncele` links, reports/puantaj shortcut, and explicit empty states.
- [ ] **Step 6: Re-run targeted tests, `pnpm --filter @workforce/web typecheck`, and `pnpm --filter @workforce/web lint`**; verify all pass.
- [ ] **Step 7: Commit** the loader, page, view, and tests with `feat: add live operations center`.

### Task 4: Integrate navigation, dashboard, and end-to-end access

**Files:**
- Modify: `apps/web/src/components/dashboard/navigation.ts`
- Modify: `apps/web/src/components/dashboard/navigation.test.ts`
- Modify: `apps/web/src/components/dashboard/dashboard-icon.tsx`
- Modify: `apps/web/src/app/dashboard/page.tsx`
- Modify: `e2e/design-system.spec.ts`

**Interfaces:**
- Consumes: `/dashboard/operations` from Task 3.
- Produces: owner/manager navigation item `operations`, dashboard entry link, and route/access regression coverage.

- [ ] **Step 1: Extend failing navigation tests** asserting owner/manager receive `{ id: "operations", href: "/dashboard/operations", label: "Operasyon merkezi" }` immediately after overview while employee does not.
- [ ] **Step 2: Run `pnpm --filter @workforce/web test -- src/components/dashboard/navigation.test.ts`** and verify the new expectation fails.
- [ ] **Step 3: Add the navigation item and an operations icon**, preserving the current dirty visual-system changes in these files.
- [ ] **Step 4: Add a dashboard call-to-action** from `İnceleme gerektirenler` to the Operations Center without duplicating the queue on the dashboard.
- [ ] **Step 5: Add Playwright coverage** asserting owner and manager can open the Operations Center, category controls and resolution links are visible, a 320px viewport does not overflow, and employee direct navigation returns to `/dashboard` without seeing the queue.
- [ ] **Step 6: Run the targeted web tests and `pnpm e2e -- e2e/design-system.spec.ts`**; verify all new assertions pass.
- [ ] **Step 7: Commit** integration files with `feat: integrate operations center navigation`.

### Task 5: Regression verification and product-gap review

**Files:**
- Modify only if verification reveals an in-scope defect.

**Interfaces:**
- Consumes: completed Tasks 1–4.
- Produces: verified feature and a post-implementation gap report for the user.

- [ ] **Step 1: Run targeted web tests** for operations, notifications, navigation, no-show, dashboard, and timesheet services; expect all pass.
- [ ] **Step 2: Run `pnpm check`**; expect format check, lint, typecheck, unit tests, and production builds to pass.
- [ ] **Step 3: Run `pnpm db:test`**; expect all pgTAP suites to pass without schema changes.
- [ ] **Step 4: Run the relevant Playwright suite** at desktop and 320px; expect access, filters, links, and layout checks to pass.
- [ ] **Step 5: Review the completed product flow** for missing actions, stale states, mobile parity, and deployment prerequisites; record only evidence-backed remaining gaps.
- [ ] **Step 6: Commit any in-scope verification fixes separately**; do not commit unrelated pre-existing work.
- [ ] **Step 7: Present the gap review and ask before GitHub push** because push changes external state and no remote has previously been configured.

