# Announcements and Read Tracking Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let owners and branch-scoped managers publish durable organization/branch announcements that employees can read on mobile with immutable recipient history.

**Architecture:** Publishing is a single database transaction that freezes eligible recipients and creates their in-app notifications. Web routes manage publication and reporting; the mobile app reads only the current user's recipient rows and marks them read. Push delivery reuses the optional notification foundation.

**Tech Stack:** PostgreSQL/Supabase RLS and RPC, Next.js Route Handlers, TypeScript, Zod, React Native/Expo, Vitest, pgTAP, Playwright

**Spec:** `docs/superpowers/specs/2026-10-16-operations-expansion-design.md`

## Global Constraints

- Owner may target the organization or selected branches; manager may target only currently assigned branches.
- V1 has immediate publish only: no drafts and no scheduled publication.
- Recipient membership is frozen at publication and does not follow later branch transfers.
- Published announcements cannot be edited or deleted; owner may withdraw with a reason and audit record.
- Expired or withdrawn announcements remain historical but are not promoted as current.

## Review Focus

- An employee assigned to two targeted branches must receive one recipient row and one notification; Task 2 pins deduplication.
- A branch transfer after publication must not add or remove historical access; Task 1 pins immutable recipients.
- A manager targeting one authorized and one unauthorized branch must get a full rejection; Task 2 pins atomic authorization.
- Expiry exactly at the current timestamp must exclude the announcement from current results while retaining history; Task 3 pins boundary behavior.
- Repeated read requests must preserve the first `read_at` and return success; Task 3 pins idempotency.

---

### Task 1: Announcement contracts and storage model

**Files:**
- Create: `packages/contracts/src/announcement.ts`
- Create: `packages/contracts/src/announcement.test.ts`
- Modify: `packages/contracts/src/index.ts`
- Modify: `packages/contracts/src/database.types.ts`
- Create: `supabase/migrations/20261016130000_announcements.sql`
- Create: `supabase/tests/announcements_test.sql`

**Interfaces:**
- Consumes: organizations, branches, employee memberships, historical branch assignments, notifications, audit logs.
- Produces: `announcements`, `announcement_branches`, `announcement_recipients`; create/list/detail/read/withdraw schemas and response types.

- [ ] **Step 1: Write failing contract tests** for title/body limits, optional future expiry, organization-versus-branch target exclusivity, non-empty branch list, and 10-character withdrawal reason.
- [ ] **Step 2: Write failing pgTAP RLS tests** for owner/manager/employee/cross-tenant select and write, immutable recipient rows, and historical access after transfer.
- [ ] **Step 3: Run contract and database tests**; expect missing modules/relations.
- [ ] **Step 4: Add tables, constraints, indexes, RLS, append-only rules, and audit triggers**; recipient uniqueness is `(announcement_id, membership_id)`.
- [ ] **Step 5: Add contracts, exports, and generated database types**.
- [ ] **Step 6: Re-run tests and typecheck**; expect pass.
- [ ] **Step 7: Commit** with `git add packages/contracts supabase && git commit -m "feat: add announcement domain model"`.

### Task 2: Atomic publication and withdrawal

**Files:**
- Modify: `supabase/migrations/20261016130000_announcements.sql`
- Modify: `supabase/tests/announcements_test.sql`
- Create: `apps/web/src/lib/announcement/service.ts`
- Create: `apps/web/src/lib/announcement/service.test.ts`
- Create: `apps/web/src/app/api/v1/announcements/route.ts`
- Create: `apps/web/src/app/api/v1/announcements/[announcementId]/route.ts`
- Create: `apps/web/src/app/api/v1/announcements/[announcementId]/withdraw/route.ts`

**Interfaces:**
- Consumes: `CreateAnnouncementInput` and authenticated actor.
- Produces: RPCs `publish_announcement(...) -> uuid`, `withdraw_announcement(uuid, text) -> void`; list/detail/publish/withdraw endpoints.

- [ ] **Step 1: Write failing pgTAP cases** for organization publication, selected branches, manager scope, mixed-scope rejection, duplicate multi-branch recipient, inactive employee exclusion, in-app notification creation, and owner-only withdrawal.
- [ ] **Step 2: Write failing route/service tests** for validation, role checks, database mappings, and absent organization IDs in client inputs.
- [ ] **Step 3: Run targeted tests**; expect missing RPC/routes.
- [ ] **Step 4: Implement publication RPC** deriving tenant and recipient memberships from server-side current assignments, inserting recipient snapshots and `ANNOUNCEMENT` notifications in one transaction.
- [ ] **Step 5: Implement withdrawal RPC** as owner-only, immutable body/targets, reason/audit, and no deletion.
- [ ] **Step 6: Implement list/detail routes and service mappers** with read/recipient counts only for authorized management roles.
- [ ] **Step 7: Run database/web tests and typecheck**; expect pass.
- [ ] **Step 8: Commit** with `git add supabase apps/web/src/lib/announcement apps/web/src/app/api/v1/announcements && git commit -m "feat(api): publish branch announcements"`.

### Task 3: Employee feed and read receipt API

**Files:**
- Create: `apps/web/src/app/api/v1/announcements/[announcementId]/read/route.ts`
- Modify: `apps/web/src/lib/announcement/service.ts`
- Modify: `apps/web/src/lib/announcement/service.test.ts`
- Modify: `packages/contracts/src/announcement.ts`

**Interfaces:**
- Consumes: current user's frozen `announcement_recipients` row.
- Produces: employee list/detail projection with `readAt`, `expiresAt`, `withdrawnAt`; idempotent mark-read endpoint preserving first timestamp.

- [ ] **Step 1: Write failing tests** for unread/current ordering, expiry boundary, withdrawn history, unknown recipient 404, cross-user read rejection, and repeated mark-read.
- [ ] **Step 2: Run targeted tests**; expect failures.
- [ ] **Step 3: Implement recipient-scoped projections**; current list orders unread first then publication time, history remains queryable.
- [ ] **Step 4: Implement atomic first-read update** and mark the linked in-app notification read when present.
- [ ] **Step 5: Run web tests and typecheck**; expect pass.
- [ ] **Step 6: Commit** with `git add apps/web/src/lib/announcement apps/web/src/app/api/v1/announcements packages/contracts/src/announcement.ts && git commit -m "feat(api): track announcement reads"`.

### Task 4: Announcement management web UI

**Files:**
- Create: `apps/web/src/app/dashboard/announcements/page.tsx`
- Create: `apps/web/src/app/dashboard/announcements/announcement-manager.tsx`
- Modify: `apps/web/src/components/dashboard/navigation.ts`
- Modify: `apps/web/src/components/dashboard/dashboard-icon.tsx`
- Modify: `e2e/admin.spec.ts`

**Interfaces:**
- Consumes: announcement and branch APIs plus current role.
- Produces: navigation item “Duyurular”, publish form, history/status/read counts, owner withdrawal action.

- [ ] **Step 1: Add failing navigation unit and Playwright tests** for owner organization target, manager authorized branches only, publication counts, expiry display, and owner-only withdrawal.
- [ ] **Step 2: Implement the route and navigation icon** using the current Ekiple surface, dark-mode, responsive, and reduced-motion patterns.
- [ ] **Step 3: Implement strict form and list states**; show selected audience before confirmation and preserve server errors without clearing input.
- [ ] **Step 4: Run targeted tests, E2E, lint, typecheck, and build**; expect pass.
- [ ] **Step 5: Commit** with `git add apps/web/src/app/dashboard/announcements apps/web/src/components/dashboard e2e/admin.spec.ts && git commit -m "feat(web): manage announcements"`.

### Task 5: Mobile announcement feed and notification target

**Files:**
- Create: `apps/mobile/src/features/session/AnnouncementsScreen.tsx`
- Create: `apps/mobile/src/features/session/announcement-presentation.ts`
- Create: `apps/mobile/src/features/session/announcement-presentation.test.ts`
- Modify: `apps/mobile/src/features/session/NotificationsScreen.tsx`
- Modify: `apps/mobile/src/features/session/SessionScreen.tsx`
- Modify: `apps/mobile/src/ui/BottomNavigation.tsx`
- Modify: `apps/mobile/src/ui/navigation.ts`
- Modify: `apps/mobile/src/ui/navigation.test.ts`

**Interfaces:**
- Consumes: employee announcement endpoints and notification payload `{ target: "announcement", announcementId }`.
- Produces: announcement list/detail experience and mark-read-on-detail behavior without adding a crowded fifth primary tab if the existing navigation limit is reached.

- [ ] **Step 1: Write failing presentation/navigation tests** for unread label, expiry/withdrawal state, body rendering as plain text, unknown target fallback, and accessibility labels.
- [ ] **Step 2: Run mobile tests**; expect missing modules/screens.
- [ ] **Step 3: Add a “Duyurular” entry from notifications/profile or an existing secondary menu** and keep the four primary employee tabs unchanged.
- [ ] **Step 4: Implement list/detail loading, retry, empty state, and first-open read call**; never interpret body as HTML.
- [ ] **Step 5: Wire notification navigation** to the detail and safely fall back when access no longer exists.
- [ ] **Step 6: Run mobile tests, lint, typecheck, and iOS/Android Expo exports**; expect pass.
- [ ] **Step 7: Commit** with `git add apps/mobile && git commit -m "feat(mobile): add announcements"`.

