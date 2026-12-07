# Public demo operations

The public demo must use a dedicated, disposable Supabase project and a separate
web deployment. Never put customer data in this project. A reset destroys the
project's user schemas, reapplies migrations, reconciles Auth, seeds the tenant,
reconciles Storage, and verifies the result. Auth and Storage are not part of the
database transaction. The app can show a temporary maintenance/retry screen.

## Provisioning and protection

For a free Render deployment, `deploy/demo/render.yaml` defines the web service
using the repository's Dockerfile. Select that custom Blueprint path and provide
the values in Render's environment settings; `sync: false` deliberately keeps
credentials and environment-specific origins out of the repository. Render does
not run the separate maintenance worker on its free plan. The demo maintenance
workflow is scheduled every five minutes and shares the reset concurrency group.
Set the protected environment variable `DEMO_APP_URL` to the exact trusted Render
HTTPS origin and secret `DEMO_INTERNAL_JOB_SECRET` to the same value as Render's
`INTERNAL_JOB_SECRET`; never use a production target. Verify it after deployment.
GitHub may delay or skip runs, and frequent requests can keep Render awake, consuming
the shared free instance hours. A sleeping service gets up to 90 seconds to respond.
The free web instance can sleep and the free Supabase project may be paused.
Neither the Blueprint nor the gateway resolves the direct-origin Auth risk below.

1. Create an empty, demo-only Supabase project and record its project reference in
   the approved secret store. Independently compare the reference and database
   connection target with production. Inventory existing Auth users: unmanaged
   accounts make reconciliation fail closed. Do not mark unrelated users as demo
   users to bypass that guard.
2. Configure provider-side Auth before opening the demo: disable new user signup,
   anonymous signup and unused OAuth/phone providers; prevent real email/SMS
   delivery and use a short access-token lifetime. Test that direct provider
   signup is refused. App `/register` protection does not configure the provider.
3. Create GitHub Environment `public-demo`. Restrict deployments to the protected
   default branch; require review for workflow/code changes and limit who may
   dispatch runs or edit environment settings. Required environment reviewers
   also pause scheduled jobs; choose and document that approval policy before
   promising unattended hourly operation. Do not duplicate these credentials as
   repository or organization secrets. GitHub secret lookup can fall back to those
   scopes, so audit them explicitly. Restrict Actions log access and set repository
   log retention (recommended: 7 days).
4. Configure the environment settings below. No Supabase access token, linked CLI
   state, `SUPABASE_DB_PASSWORD`, or separate CLI installation is needed: the
   installed, pinned Supabase 2.117.0 launcher uses the validated database URL.
   Initial project binding is the independent comparison of both refs and both
   origins; do not run `supabase link` as a substitute for these guards.
5. Configure the separate web deployment with `DEMO_MODE=true`, its own public
   Supabase URL/key and server-only credentials per the app's environment template.
   Ensure it points to this same demo project. Keep privileged keys out of client
   bundles, README, screenshots, issue reports and chat.

| Environment type | Name                        | Purpose                                                                                              |
| ---------------- | --------------------------- | ---------------------------------------------------------------------------------------------------- |
| Secret           | `DEMO_PROJECT_REF`          | Dedicated demo project's 20-letter reference                                                         |
| Secret           | `EXPECTED_DEMO_PROJECT_REF` | Independently checked allowlisted reference; must match                                              |
| Secret           | `PRODUCTION_PROJECT_REF`    | Actual production reference to explicitly exclude; supply it even though the script permits omission |
| Secret           | `DEMO_DATABASE_URL`         | Complete password-bearing PostgreSQL URL for only the demo project                                   |
| Secret           | `DEMO_SERVICE_ROLE_KEY`     | Demo project's server-only Auth/Storage administration credential                                    |
| Secret           | `DEMO_OWNER_PASSWORD`       | Shared synthetic owner password restored every reset                                                 |
| Variable         | `DEMO_SUPABASE_URL`         | Exact `https://<demo-ref>.supabase.co` origin                                                        |
| Variable         | `DEMO_OWNER_EMAIL`          | Fixed `owner@workforce-demo.invalid` fixture address                                                 |

The database URL must use `/postgres`, no query or fragment, a supported port, and
either `db.<demo-ref>.supabase.co` with user `postgres`, or a Supabase pooler host
with user `postgres.<demo-ref>`. URL-encode password characters. Prefer a direct
connection where the runner has connectivity, otherwise a session pooler on 5432.
Check values in the protected provider/settings UI; never print them to diagnose a
failure. The configured Node version is 22.20.0 and pnpm is 12.5.1; dependency
installation is frozen and actions use exact release versions.

## First reset and routine operation

After provisioning and review, select **Public demo reset → Run workflow** on the
protected default branch. Confirm the selected GitHub Environment and reviewed
commit, then approve it if environment policy requires approval. This performs
local format/contracts checks before receiving credentials in the final step.
`pnpm demo:reset` runs every phase and verification; the next command,
`pnpm demo:verify`, independently repeats read-only SQL and Storage download
verification. A failed reset prevents that next command from running.

The scheduler requests a run at minute 7 of every hour in UTC (`7 * * * *`). GitHub
may delay or skip scheduled execution, and inactive repositories may have
schedules disabled. Treat the UI's next-reset time as an estimate; check the last
successful Actions run. Concurrency group `public-demo-reset` permits one running
reset, with `cancel-in-progress: false`. Pending runs may be replaced by newer
pending runs; it is not a durable queue. Never run a separate workstation reset
concurrently: the GitHub lock cannot serialize commands outside this workflow.

Before publishing the URL/credentials, verify:

- The first manual job and a second complete reset succeed; the latter restores
  known Auth identities and the same synthetic tenant scenarios.
- OWNER login, both branches, dashboard/operations categories, employee creation,
  manager assignment and shift creation work; a later reset removes those edits.
- Registration and outward email/SMS/push are disabled, the notice is visible, and
  transient failure/retry does not disclose backend errors.
- Both private `demo/` fixture files download through verification. The existing
  seed's employee-document UI paths are different and leave-document metadata is
  absent: successful fixture verification does **not** prove UI downloads work.
- Only the final reset step receives environment secrets; logs contain safe phase
  names/success messages and no database or Auth dumps. This workflow uploads no
  artifacts. Keep only the redacted Actions logs under the retention policy.

## Accepted direct-origin Auth risk

Application route guards cannot prevent a visitor with the public Supabase URL,
public key and shared OWNER session from calling the provider's Auth endpoint
directly. Direct-origin credential changes can temporarily lock out other visitors
until reset restores the account. Provider-side signup disabling closes new signup
but does not by itself block all authenticated account updates. The demo owner
accepted this availability risk on 2026-12-07. Periodic resets, short token lifetime
and synthetic-only data limit impact but do not prevent account takeover. The
application cannot claim a provider-level credential lock based on the gateway
alone. Revoke compromised sessions
through the provider as needed; restoring a password is not proof every old access
token is immediately invalid.

## Interrupted reset, diagnosis and recovery

Do not cancel a running reset routinely. A timeout, runner loss or phase failure
can leave the demo partially restored; keep the deployment in maintenance or
unpublished until recovery. After confirming the previous process has stopped,
dispatch the **entire** workflow again with the same validated target. Every phase
is designed for a full rerun, including partially staged Auth email conflicts and
partially reconciled Storage. Do not resume at a hand-selected phase or bypass
target/ownership checks. Do not manually delete Auth/Storage rows in SQL.

| Safe failure indication | Operator checks, without copying values into logs                                                                                          |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Configuration failure   | Required setting names, matching refs, production exclusion, exact API origin and database URL shape                                       |
| Schema reset            | Runner connectivity, database credential validity, pinned CLI version, reviewed migration failure on a disposable local environment        |
| Auth reconciliation     | Correct demo administration key, provider availability, unmanaged/wrong-organization users; investigate ownership before changing anything |
| Tenant seed             | Migration/fixture compatibility and presence of all fixed Auth identities; retain the transaction failure boundary                         |
| Storage reconciliation  | API availability, bucket access and only `demo/` descendants; never widen cleanup to an entire bucket                                      |
| Verification            | SQL scenario counts/integrity and both fixture downloads; leave demo unavailable until a full rerun passes                                 |

The reset intentionally suppresses subprocess output and upstream error bodies.
Do not enable shell tracing, dump environments, echo URLs/keys or upload database,
Auth or Storage inventories to get more detail. Reproduce with synthetic local
inputs or inspect protected provider diagnostics; retain only a redacted phase,
run ID, commit and timing in incident notes.

## Disable, rollback and rotation

Disable **Public demo reset** in Actions to stop new scheduled/manual execution,
then let a running job finish where possible. If an unsafe target is suspected,
stop that run immediately and revoke its credentials; assume partial state until
checked. Remove public traffic or unpublish the demo during investigation.

Rollback means revert the faulty code/migration through review to a known compatible
commit on the protected branch, redeploy the matching app, and run a complete reset
after re-enabling the workflow. It cannot recover visitors' erased edits; those are
intentionally disposable. Never restore production backups into the demo.

Rotate the demo database password, server administration key and OWNER password in
the provider/secret store, then update corresponding `public-demo` secrets and web
deployment settings together. Regenerate the password-bearing database URL safely.
Revoke old credentials/sessions where supported, perform a manual reset and login
verification, and update any intentionally published shared login details. Never
publish privileged keys. Changing project requires independently rechecking both
allowlisted refs, API/database origins and production exclusion before resuming.

## Local checks and deployment gap

`pnpm demo:test` runs isolated process/API tests and removes optional real-database
probe settings. Ordinary CI's `demo-local` job has no environment/secrets and never
calls `demo:reset` or `demo:verify`. Existing quality/db/E2E gates remain separate.

Task 5's optional `pnpm e2e:demo` owns a fresh localhost:3106 server and requires
`DEMO_E2E=true`, `DEMO_E2E_DISPOSABLE=true`, loopback public/server backend origins,
and a seeded disposable local database. OWNER mutations additionally require
`DEMO_E2E_OWNER_EMAIL` / `DEMO_E2E_OWNER_PASSWORD`. It refuses hosted targets; do not
point it at this public project. The app's hosted-only Admin-origin validator still
needs an appropriate local harness before full local OWNER acceptance can run.

Repository tests do not provision GitHub protections, validate provider settings,
prove hosted connectivity, or execute remote resets. External provisioning, the
two manual reset acceptance runs, browser acceptance, provider risk sign-off and
public deployment remain explicit release prerequisites. This repository change
does not assert that a live demo or functioning hourly schedule has been deployed.

## Acceptance record — 2026-12-04

- `pnpm check`: PASS (format, lint, typecheck, 279 tests and production build).
- `pnpm demo:test`: PASS (53 passed, 10 intentionally skipped).
- `pnpm db:verify-clean`: FAIL as expected for a non-empty local database: 11 Auth
  users, 1 organization, 11 memberships, 2 branches and 8 employees were present.
  No reset was performed because it would destroy that local state.
- `pnpm db:test` and `pnpm e2e`: NOT RUN in this acceptance pass; the required
  clean disposable local database was unavailable. Earlier Task 6 database tests
  reported 11 failures among 538 assertions against the dirty local state.
- Protected remote resets, OWNER browser smoke, provider risk sign-off and public
  deployment: NOT RUN; no configured protected environment or credentials were
  available in this worktree.

Decision: NO-GO for publishing the shared demo. Local code/test gates pass, but
clean-database acceptance and all protected hosted acceptance criteria remain
open. Preserve the existing local database; rerun the documented acceptance only
against an explicitly disposable, empty database and provisioned demo environment.
