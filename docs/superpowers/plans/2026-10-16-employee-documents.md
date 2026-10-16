# Employee Documents and Expiry Tracking Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Store private versioned employee documents, expose them only to authorized users through short-lived downloads, and alert managers before expiry.

**Architecture:** Metadata and document types live in tenant-scoped PostgreSQL tables; bytes live in a private Supabase Storage bucket with object-path policies. Upload uses server-generated object paths and compensating cleanup, while download authorization returns a short-lived signed URL. A scheduled RPC creates deduplicated 30/7/1-day and expired alerts.

**Tech Stack:** Supabase PostgreSQL, Storage RLS and signed URLs, Next.js Route Handlers, TypeScript, Zod, React Native/Expo, Vitest, pgTAP, Playwright

**Spec:** `docs/superpowers/specs/2026-10-16-operations-expansion-design.md`

## Global Constraints

- Bucket `employee-documents` is private; accepted formats are PDF, JPEG, and PNG, maximum 5 MB.
- Object path is server-generated as `organization/employee/document/version`; clients never choose tenant/employee path segments.
- Owner sees all, manager sees employees in currently assigned branches, employee sees only self.
- Employee is read-only in V1; owner/authorized manager uploads.
- Replacement never deletes old metadata/file: prior version becomes `SUPERSEDED`.
- Default reminders are 30, 7, and 1 day before expiry plus an expired state.

## Review Focus

- A misleading extension or browser-provided MIME must not bypass server content checks; Task 2 pins signature validation.
- A manager who loses branch scope must immediately lose signed-download access; Tasks 1 and 2 pin current authorization.
- Upload success followed by metadata failure must not leave an untracked accessible object; Task 2 pins cleanup.
- Repeated daily jobs must not duplicate the same document/threshold notification; Task 3 pins deduplication.
- Replacing a document must preserve the old version while reminders apply only to the current version; Tasks 1 and 3 pin it.

---

### Task 1: Document metadata, types, storage policies, and contracts

**Files:**
- Create: `packages/contracts/src/employee-document.ts`
- Create: `packages/contracts/src/employee-document.test.ts`
- Modify: `packages/contracts/src/index.ts`
- Modify: `packages/contracts/src/database.types.ts`
- Create: `supabase/migrations/20261016140000_employee_documents.sql`
- Create: `supabase/tests/employee_documents_test.sql`

**Interfaces:**
- Consumes: employees, branch assignments, manager scope, memberships, audit logs, `storage.objects`.
- Produces: `document_types`, `employee_documents`; status `CURRENT | SUPERSEDED`; private bucket and object policies; create/type/list schemas.

- [ ] **Step 1: Write failing contract tests** for names, issue/expiry ordering, required expiry by type, MIME allowlist, 5 MB size, reminder days, and UUID parameters.
- [ ] **Step 2: Write failing pgTAP tests** for owner/manager/employee/cross-tenant metadata reads, upload permissions, storage object access, current scope loss, version immutability, and no deletes.
- [ ] **Step 3: Run contract/database tests**; expect missing schemas/relations/bucket.
- [ ] **Step 4: Add metadata tables, constraints, indexes, RLS, audit/version rules, and private bucket policies**; store opaque object path internally only.
- [ ] **Step 5: Add contracts, exports, generated types, and safe API projection that omits `storagePath`**.
- [ ] **Step 6: Re-run tests and typecheck**; expect pass.
- [ ] **Step 7: Commit** with `git add packages/contracts supabase && git commit -m "feat: add employee document model"`.

### Task 2: Secure upload, replacement, and signed download APIs

**Files:**
- Create: `apps/web/src/lib/document/file-validation.ts`
- Create: `apps/web/src/lib/document/file-validation.test.ts`
- Create: `apps/web/src/lib/document/service.ts`
- Create: `apps/web/src/lib/document/service.test.ts`
- Create: `apps/web/src/app/api/v1/document-types/route.ts`
- Create: `apps/web/src/app/api/v1/employees/[employeeId]/documents/route.ts`
- Create: `apps/web/src/app/api/v1/employee-documents/[documentId]/download/route.ts`
- Create: `apps/web/src/app/api/v1/employee-documents/[documentId]/replace/route.ts`

**Interfaces:**
- Consumes: multipart `file`, `documentTypeId`, display name, issue/expiry dates; authenticated user.
- Produces: `validateDocumentFile(bytes, declaredMime, filename)`; list/upload/replace endpoints; download endpoint returning a server-created signed URL expiring in 60 seconds.

- [ ] **Step 1: Write failing file tests** for PDF/JPEG/PNG magic bytes, double extensions, mismatched MIME, empty/truncated/polyglot-like headers, 5 MB boundary, and unsafe names.
- [ ] **Step 2: Write failing service/route tests** for role/scope, server path generation, type expiry rule, replacement transaction, signed URL lifetime, hidden path, and storage cleanup after metadata failure.
- [ ] **Step 3: Run targeted tests**; expect missing modules/routes.
- [ ] **Step 4: Implement byte-signature validation and normalized display names**; never trust the browser MIME alone.
- [ ] **Step 5: Implement upload orchestration** with random document/version IDs, private storage upload, metadata RPC, and best-effort compensating delete if metadata fails.
- [ ] **Step 6: Implement atomic replacement RPC** that inserts the next version and marks the prior current row superseded without deleting it.
- [ ] **Step 7: Implement download authorization immediately before signed URL creation** and return no object path.
- [ ] **Step 8: Run web tests, typecheck, and build**; expect pass.
- [ ] **Step 9: Commit** with `git add apps/web/src/lib/document apps/web/src/app/api/v1/document-types apps/web/src/app/api/v1/employees apps/web/src/app/api/v1/employee-documents && git commit -m "feat(api): secure employee documents"`.

### Task 3: Expiry detection and dashboard alerts

**Files:**
- Modify: `supabase/migrations/20261016140000_employee_documents.sql`
- Modify: `supabase/tests/employee_documents_test.sql`
- Create: `apps/web/src/app/api/internal/jobs/document-expiry/route.ts`
- Create: `apps/web/src/lib/jobs/document-expiry.ts`
- Create: `apps/web/src/lib/jobs/document-expiry.test.ts`
- Create: `apps/web/src/lib/dashboard/expiring-documents.ts`
- Create: `apps/web/src/lib/dashboard/expiring-documents.test.ts`
- Create: `apps/web/src/components/dashboard/expiring-documents-list.tsx`
- Modify: `apps/web/src/app/dashboard/page.tsx`
- Modify: `scripts/run-maintenance-jobs.mjs`

**Interfaces:**
- Consumes: current document versions with expiry dates, document-type reminder days, current authorized owner/managers.
- Produces: RPC `detect_expiring_documents(p_today date) -> jsonb`; internal job; dashboard list containing employee, type, expiry date, and days remaining but no file path.

- [ ] **Step 1: Write failing pgTAP tests** for 30/7/1 boundaries, expired state, custom reminder days, duplicate run, superseded exclusion, inactive employee, and manager branch recipients.
- [ ] **Step 2: Write failing dashboard/job tests** for authorization, Istanbul date, empty state, and safe projections.
- [ ] **Step 3: Run targeted tests**; expect missing RPC/modules.
- [ ] **Step 4: Implement idempotent detection RPC** with notification dedupe key `documentId + version + threshold`; generate `DOCUMENT_EXPIRING` in-app notifications only for current authorized managers/owner.
- [ ] **Step 5: Implement the authenticated internal route and add it to the maintenance runner**.
- [ ] **Step 6: Implement the dashboard query/component** below current operational cards and link to the employee document view.
- [ ] **Step 7: Run database/web tests and typecheck**; expect pass.
- [ ] **Step 8: Commit** with `git add supabase apps/web/src/app/api/internal/jobs/document-expiry apps/web/src/lib/jobs apps/web/src/lib/dashboard apps/web/src/components/dashboard apps/web/src/app/dashboard/page.tsx scripts/run-maintenance-jobs.mjs && git commit -m "feat: alert on expiring employee documents"`.

### Task 4: Document management web UI

**Files:**
- Create: `apps/web/src/app/dashboard/documents/page.tsx`
- Create: `apps/web/src/app/dashboard/documents/document-manager.tsx`
- Modify: `apps/web/src/components/dashboard/navigation.ts`
- Modify: `apps/web/src/components/dashboard/dashboard-icon.tsx`
- Modify: `apps/web/src/app/dashboard/employees/employee-manager.tsx`
- Modify: `e2e/admin.spec.ts`

**Interfaces:**
- Consumes: document type/list/upload/replace/download APIs and current role.
- Produces: “Belgeler” navigation, expiry filters, upload/replace dialogs, and employee-level document access.

- [ ] **Step 1: Add failing navigation and Playwright tests** for type creation, authorized upload, invalid file rejection, replacement history, signed download, manager scope, dark mode, and 320 px layout.
- [ ] **Step 2: Implement the navigation/page** following existing Ekiple page-header, surface, icon, focus, and reduced-motion patterns.
- [ ] **Step 3: Implement upload/replace dialogs** with 5 MB/type guidance, explicit progress, server errors, and success refresh.
- [ ] **Step 4: Display metadata history without exposing storage paths** and request a fresh signed URL only after a download click.
- [ ] **Step 5: Run targeted E2E, lint, typecheck, build, and accessibility checks**; expect pass.
- [ ] **Step 6: Commit** with `git add apps/web/src/app/dashboard/documents apps/web/src/components/dashboard apps/web/src/app/dashboard/employees e2e/admin.spec.ts && git commit -m "feat(web): manage employee documents"`.

### Task 5: Employee mobile document access and final documentation

**Files:**
- Create: `apps/mobile/src/features/session/DocumentsScreen.tsx`
- Create: `apps/mobile/src/features/session/document-presentation.ts`
- Create: `apps/mobile/src/features/session/document-presentation.test.ts`
- Modify: `apps/mobile/src/features/session/ProfileScreen.tsx`
- Modify: `apps/mobile/src/features/session/NotificationsScreen.tsx`
- Modify: `apps/mobile/src/features/session/SessionScreen.tsx`
- Modify: `docs/self-hosting.md`
- Modify: `docs/architecture.md`
- Modify: `docs/testing-strategy.md`
- Modify: `.env.example`

**Interfaces:**
- Consumes: self-scoped document list/download endpoints and notification target `{ target: "document", documentId }`.
- Produces: profile “Belgelerim” entry, metadata/status list, system-browser signed download, safe notification fallback.

- [ ] **Step 1: Write failing mobile tests** for current/superseded/expired labels, empty/error states, inaccessible notification target, and opening only HTTPS signed URLs.
- [ ] **Step 2: Run mobile tests**; expect missing modules/screen.
- [ ] **Step 3: Implement profile navigation and read-only list** with accessible rows and no local persistence of signed URLs.
- [ ] **Step 4: Implement on-demand download/open behavior**; expired signed URL requests are retried by requesting a new URL, never by caching credentials.
- [ ] **Step 5: Document private bucket setup, maintenance scheduling, push-optional operation, backup implications, and real-device acceptance matrix**.
- [ ] **Step 6: Run `pnpm db:test`, `pnpm check`, targeted E2E, and Expo iOS/Android exports**; expect all pass.
- [ ] **Step 7: Commit** with `git add apps/mobile docs .env.example && git commit -m "feat(mobile): expose employee documents"`.

