# Employee CSV Import Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Import up to 500 employees and historical branch assignments from an Excel-compatible UTF-8 CSV through a validated preview and atomic commit.

**Architecture:** Preview and commit both parse the uploaded file on the server with the same pure parser; preview writes nothing, while commit re-hashes/re-validates the same file and calls one atomic database RPC. Import history stores normalized row outcomes and a content hash, never the raw file.

**Tech Stack:** Next.js Route Handlers and FormData, TypeScript, Zod, PostgreSQL/Supabase RPC and RLS, Vitest, pgTAP, Playwright

**Spec:** `docs/superpowers/specs/2026-10-16-operations-expansion-design.md`

## Global Constraints

- Accept only UTF-8 CSV, maximum 2 MB and 500 data rows; do not add an XLSX parser.
- Required columns are `employee_number`, `full_name`, `email`, `job_title`, `branch_name`, `assignment_type`, `assignment_start_date`; email and job title values may be blank.
- `assignment_type` is exactly `PRIMARY` or `SUPPORT`.
- Preview performs no database write; any error prevents commit.
- Commit is one transaction and the same content hash cannot be committed twice.

## Review Focus

- UTF-8 BOM, Turkish characters, quoted commas, CRLF, and escaped quotes must parse correctly; Task 1 pins them.
- Spreadsheet formula prefixes in imported/exported values must be neutralized without corrupting ordinary text; Task 1 pins them.
- Duplicate employee numbers/emails inside the file or database must block commit with row errors; Tasks 2 and 3 pin them.
- A manager importing an unauthorized branch name must receive a row error, not partial data; Task 2 pins scope.
- Retrying after a lost response must return the existing batch rather than duplicate employees; Task 3 pins hash idempotency.

---

### Task 1: Pure CSV parser and contracts

**Files:**
- Create: `packages/contracts/src/employee-import.ts`
- Create: `packages/contracts/src/employee-import.test.ts`
- Modify: `packages/contracts/src/index.ts`
- Create: `apps/web/src/lib/workforce/employee-import-csv.ts`
- Create: `apps/web/src/lib/workforce/employee-import-csv.test.ts`

**Interfaces:**
- Consumes: UTF-8 bytes and exact template headers.
- Produces: `parseEmployeeImportCsv(bytes: Uint8Array): ParsedEmployeeImport`; normalized rows with source row numbers and syntax issues; preview/commit response schemas.

- [ ] **Step 1: Write failing parser tests** for BOM, Turkish text, RFC-style quoting, CRLF/LF, empty optional values, missing/extra headers, invalid dates/types, 501 rows, 2 MB limit, duplicate identifiers, and formula-prefixed cells.
- [ ] **Step 2: Run targeted contract/web tests**; expect missing modules.
- [ ] **Step 3: Implement a small deterministic parser** without a new dependency; reject NUL/non-UTF-8 replacement characters and normalize only documented whitespace/case fields.
- [ ] **Step 4: Implement strict Zod contracts** for row errors/warnings, preview counts, content hash, and committed batch summary.
- [ ] **Step 5: Re-run tests and typecheck**; expect pass.
- [ ] **Step 6: Commit** with `git add packages/contracts apps/web/src/lib/workforce && git commit -m "feat: parse employee import CSV"`.

### Task 2: Database validation and import transaction

**Files:**
- Create: `supabase/migrations/20261016120000_employee_csv_import.sql`
- Create: `supabase/tests/employee_csv_import_test.sql`
- Modify: `packages/contracts/src/database.types.ts`

**Interfaces:**
- Consumes: normalized JSON rows plus SHA-256 content hash; current authenticated owner/manager.
- Produces: `employee_import_batches`, `employee_import_rows`; RPC `commit_employee_import(p_content_hash text, p_rows jsonb) -> uuid`.

- [ ] **Step 1: Write failing pgTAP tests** for owner import, manager branch scope, cross-tenant branch names, inactive/missing/ambiguous branch, database duplicate number/email, overlapping primary assignments, rollback on row failure, audit rows, and hash uniqueness.
- [ ] **Step 2: Run `pnpm db:test`**; expect missing relations/RPC.
- [ ] **Step 3: Add batch/row tables, indexes, RLS, append-only/audit behavior, and generated types**; do not store raw CSV.
- [ ] **Step 4: Implement the security-definer RPC** deriving organization/actor, resolving branch names case-insensitively within the tenant, enforcing current manager scope, creating employees plus assignments, and storing e-mail details only when provided.
- [ ] **Step 5: Re-run all database tests**; expect full rollback for every invalid batch and no duplicate on repeated hash.
- [ ] **Step 6: Commit** with `git add supabase packages/contracts/src/database.types.ts && git commit -m "feat: add atomic employee import"`.

### Task 3: Preview and commit APIs

**Files:**
- Create: `apps/web/src/lib/workforce/employee-import.ts`
- Create: `apps/web/src/lib/workforce/employee-import.test.ts`
- Create: `apps/web/src/app/api/v1/employees/import/template/route.ts`
- Create: `apps/web/src/app/api/v1/employees/import/preview/route.ts`
- Create: `apps/web/src/app/api/v1/employees/import/commit/route.ts`
- Modify: `packages/contracts/src/api.ts`

**Interfaces:**
- Consumes: multipart field `file` on preview and commit; commit must resend the same file selected for preview.
- Produces: downloadable UTF-8 BOM template; preview with row issues and SHA-256 hash; atomic commit result or existing idempotent batch.

- [ ] **Step 1: Write failing service/route tests** for MIME/name/size limits, no-file, empty file, unauthorized role, preview no-write, changed file between preview/commit, duplicate hash retry, and stable safe errors.
- [ ] **Step 2: Run targeted tests**; expect missing routes/services.
- [ ] **Step 3: Implement server-side upload extraction and shared validation**; do not trust client preview rows or organization/branch IDs.
- [ ] **Step 4: Implement preview database lookups** that convert branch/duplicate/scope problems into row-numbered errors without writes.
- [ ] **Step 5: Implement commit by reparse/revalidation plus RPC**; require the preview hash field to match the uploaded bytes before commit.
- [ ] **Step 6: Implement the template response** with exact headers, one commented/example-free data area, BOM, and attachment headers.
- [ ] **Step 7: Run web tests, typecheck, and build**; expect pass.
- [ ] **Step 8: Commit** with `git add apps/web/src/lib/workforce apps/web/src/app/api/v1/employees/import packages/contracts/src/api.ts && git commit -m "feat(api): preview and commit employee imports"`.

### Task 4: Employee import web experience

**Files:**
- Create: `apps/web/src/app/dashboard/employees/employee-import-dialog.tsx`
- Modify: `apps/web/src/app/dashboard/employees/employee-manager.tsx`
- Modify: `e2e/admin.spec.ts`
- Modify: `docs/README.md`

**Interfaces:**
- Consumes: template, preview, and commit endpoints.
- Produces: “CSV ile içe aktar” dialog with file selection, preview totals, row issue table, commit confirmation, and completed summary.

- [ ] **Step 1: Add failing Playwright tests** for template download, valid preview, invalid row blocking, manager unauthorized branch, successful commit, retry, and refreshed employee list.
- [ ] **Step 2: Implement the dialog state machine** `SELECT -> PREVIEWING -> REVIEW -> COMMITTING -> COMPLETE`; preserve the same `File` object through commit and clear it on close.
- [ ] **Step 3: Add accessible error summary and row table**; errors prevent the commit button, warnings do not.
- [ ] **Step 4: Document Excel/LibreOffice/Sheets save-as-CSV steps and e-mail-optional/account-invite behavior**.
- [ ] **Step 5: Run targeted E2E, `pnpm check`, and `pnpm db:test`**; expect pass.
- [ ] **Step 6: Commit** with `git add apps/web/src/app/dashboard/employees e2e/admin.spec.ts docs/README.md && git commit -m "feat(web): add employee CSV import"`.

