# Windows Self-Hosted Release Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publish a Windows 10/11 x64 ZIP that installs and operates a clean Docker-based Ekiple stack plus one signed Android APK that connects at runtime to any compatible installation.

**Architecture:** Build one immutable Next.js/worker image whose installation-specific values are injected at runtime, package a pinned production Supabase Compose appliance behind a controlled gateway, and drive installation/lifecycle through resumable PowerShell. The Android app stores a validated public connection manifest and creates its Supabase/API clients from that runtime configuration instead of `EXPO_PUBLIC_*` values.

**Tech Stack:** Windows PowerShell 5.1+, Docker Desktop/Compose/WSL2, Supabase self-host Docker, Next.js 16, Node.js 22, Expo 57/EAS, React Native 0.86, GitHub Actions/GHCR, Vitest, pgTAP, Playwright, Pester

**Spec:** `docs/superpowers/specs/2026-12-03-windows-self-host-release-design.md`

## Global Constraints

- Support only Windows 10/11 x64 in the first release; reject ARM Windows, Windows Server, macOS, and Linux installers.
- Require at least 4 GB RAM and 40 GB free SSD; recommend 8 GB+ RAM and 80 GB+ SSD.
- Do not install Node.js or pnpm on the customer host; only Docker Desktop/WSL2 may be installed as prerequisites.
- Package no demo data, real domain, database volume, service secret, Cloudflare token, signing key, or Windows certificate.
- Publish `Ekiple-Windows-x64-vX.Y.Z.zip`, `Ekiple-Android-vX.Y.Z.apk`, and `SHA256SUMS.txt` for each SemVer tag.
- First Windows release is not Authenticode-signed and must explain SmartScreen plus SHA-256 verification; the APK remains consistently Android-signed as `com.ekiple.app`.
- Public mode requires HTTPS; service-role/database/internal secrets must never appear in the APK, QR manifest, browser bundle, release artifact, or logs.
- The default installation creates no tenant; only a short-lived, one-use local bootstrap/recovery link may create or recover the first OWNER.

## Review Focus

- Installer restart after WSL/Docker reboot or user-login interruption must resume without regenerating secrets or corrupting state; Task 6 tests each checkpoint.
- Two installations using the same web image but different domains/keys must remain isolated and receive correct runtime configuration; Task 1 tests this explicitly.
- A forged, downgraded, wrong-prefix, HTTP-public, or incompatible mobile manifest must be rejected before credentials are requested; Task 4 tests each input.
- Backup/restore/update failure, disk exhaustion, and registry outage must leave the prior usable stack/data intact; Task 7 tests rollback boundaries.
- Bootstrap/recovery token replay, partial onboarding, expiry, or leaked raw token must not create a second owner/tenant or destroy data; Task 2 tests these cases.

---

### Task 1: Remove Build-Time Web Installation Coupling

**Files:**
- Modify: `apps/web/src/lib/env/public.ts`
- Modify: `apps/web/src/lib/env/server.ts`
- Create: `apps/web/src/lib/env/runtime-config.ts`
- Create: `apps/web/src/lib/env/runtime-config.test.ts`
- Modify: `apps/web/src/lib/supabase/client.ts`
- Modify: `apps/web/src/lib/supabase/server.ts`
- Modify: `apps/web/src/lib/supabase/proxy.ts`
- Modify: `apps/web/src/lib/supabase/public.ts`
- Modify: `apps/web/src/lib/supabase/admin.ts`
- Modify: `apps/web/src/lib/auth/request-client.ts`
- Create: `apps/web/src/app/api/v1/installation/runtime-config/route.ts`
- Create: `apps/web/src/app/api/v1/installation/runtime-config/route.test.ts`
- Modify: `Dockerfile`
- Modify: `apps/web/.env.example`

**Interfaces:**
- Consumes: server runtime values `APP_URL`, `SUPABASE_INTERNAL_URL`, `SUPABASE_PUBLIC_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_SECRET_KEY`.
- Produces: `getServerSupabaseConfig(): ServerSupabaseConfig`, `getBrowserSupabaseConfig(): BrowserSupabaseConfig`, and public `GET /api/v1/installation/runtime-config -> { apiOrigin, supabaseOrigin, publishableKey, version }`.

- [ ] **Step 1: Write runtime configuration tests**

Assert server clients use `SUPABASE_INTERNAL_URL`, browser configuration exposes only the public URL/publishable key, forbidden secret-shaped fields are absent, malformed URLs fail, and two environment objects yield two different configs without rebuilding/import cache leakage.

- [ ] **Step 2: Run focused tests and verify they fail**

Run: `pnpm --filter @workforce/web test -- src/lib/env/runtime-config.test.ts src/app/api/v1/installation/runtime-config/route.test.ts`

Expected: FAIL because the runtime interfaces and route do not exist.

- [ ] **Step 3: Implement runtime config parsing**

Define exact types `{ apiOrigin: string; supabaseOrigin: string; publishableKey: string; version: 1 }` and `{ internalUrl: string; publicUrl: string; publishableKey: string; secretKey: string }`. Browser config may be read from a server-rendered `window.__EKIPLE_RUNTIME_CONFIG__` value or the public endpoint, but client creation must remain deterministic and testable.

- [ ] **Step 4: Migrate all web Supabase factories**

Use internal URL for Server Components/admin/request clients and public runtime URL for browser clients. Remove every `NEXT_PUBLIC_SUPABASE_*` reference from `apps/web/src`.

- [ ] **Step 5: Make the Docker image installation-neutral**

Delete Supabase build args/ENV from `Dockerfile`; add a test assertion that `docker build .` requires no installation URL/key and that `rg "NEXT_PUBLIC_SUPABASE" Dockerfile apps/web/src` returns no matches.

- [ ] **Step 6: Run web tests and two-container smoke test**

Run: `pnpm --filter @workforce/web test && pnpm --filter @workforce/web build`

Expected: PASS. Start the same image digest twice with different runtime env files and assert each runtime-config endpoint returns only its own public origin/key.

- [ ] **Step 7: Commit**

```bash
git add apps/web Dockerfile
git commit -m "feat: configure web installations at runtime"
```

### Task 2: Add One-Time First-Owner Bootstrap and Recovery

**Files:**
- Create: `supabase/migrations/20261203100000_installation_bootstrap.sql`
- Create: `supabase/tests/installation_bootstrap_test.sql`
- Modify: `packages/contracts/src/organization.ts`
- Modify: `packages/contracts/src/organization.test.ts`
- Modify: `packages/contracts/src/index.ts`
- Create: `apps/web/src/lib/installation/bootstrap.ts`
- Create: `apps/web/src/lib/installation/bootstrap.test.ts`
- Create: `apps/web/src/app/setup/[token]/page.tsx`
- Create: `apps/web/src/app/setup/[token]/setup-form.tsx`
- Create: `apps/web/src/app/api/v1/installation/bootstrap/route.ts`
- Create: `apps/web/src/app/api/v1/installation/bootstrap/route.test.ts`
- Create: `apps/web/src/app/api/v1/installation/recovery/route.ts`
- Create: `apps/web/src/app/api/v1/installation/recovery/route.test.ts`
- Modify: `apps/web/src/app/register/page.tsx`

**Interfaces:**
- Consumes: a 32-byte random raw token supplied only in the local setup/recovery URL; database stores only SHA-256 digest, purpose, creation, expiry, and consumption metadata.
- Produces: SQL functions `issue_installation_token(p_digest bytea, p_purpose text, p_expires_at timestamptz)`, `complete_initial_owner(p_digest bytea, p_user_id uuid, p_organization_name text) -> uuid`, and server `completeInstallationBootstrap(input): Promise<{ organizationId: string }>`.

- [ ] **Step 1: Write pgTAP tests for token lifecycle**

Cover only one initial token when no organization exists, digest-only storage, expiry, wrong digest, one-use consumption, replay rejection, one tenant maximum, recovery issuance with existing data, recovery not deleting records, and transaction rollback leaving an unconsumed token after organization/membership failure.

- [ ] **Step 2: Run pgTAP and verify failure**

Run: `pnpm exec supabase test db supabase/tests/installation_bootstrap_test.sql`

Expected: FAIL because tables/functions do not exist.

- [ ] **Step 3: Implement migration and grants**

Keep token tables in a private schema, revoke access from `anon`/`authenticated`, grant execution only to `service_role`, enforce one active initial token and one organization per installation, and audit issuance/consumption without raw tokens.

- [ ] **Step 4: Write contract and service tests**

Define `installationBootstrapSchema` with token, organization name, full name, email, strong password, and confirmation. Test idempotent retry when Auth user creation succeeded but database completion failed, and ensure errors never echo token/password.

- [ ] **Step 5: Implement server bootstrap/recovery services**

Use the Auth Admin API to create or recover a user tagged with the token digest/installation ID; then call the transactional RPC. On retry, locate only the tagged matching user. Never enable public Auth signup for this flow.

- [ ] **Step 6: Build setup UI and close general registration**

`/setup/[token]` submits to the bootstrap route; expired/used tokens show recovery instructions. `/register` explains that new companies are created only during local installation and does not expose signup.

- [ ] **Step 7: Verify database, contract, route, and partial-failure tests**

Run: `pnpm db:test && pnpm --filter @workforce/contracts test && pnpm --filter @workforce/web test -- src/lib/installation apps/web/src/app/api/v1/installation`

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add supabase/migrations supabase/tests packages/contracts apps/web/src/lib/installation apps/web/src/app/setup apps/web/src/app/api/v1/installation apps/web/src/app/register
git commit -m "feat: secure first-owner installation bootstrap"
```

### Task 3: Expose a Safe Versioned Mobile Connection Manifest

**Files:**
- Create: `packages/contracts/src/installation.ts`
- Create: `packages/contracts/src/installation.test.ts`
- Modify: `packages/contracts/src/index.ts`
- Create: `apps/web/src/lib/installation/manifest.ts`
- Create: `apps/web/src/lib/installation/manifest.test.ts`
- Create: `apps/web/src/app/api/v1/installation/manifest/route.ts`
- Create: `apps/web/src/app/api/v1/installation/manifest/route.test.ts`
- Create: `apps/web/src/app/dashboard/installation/page.tsx`
- Create: `apps/web/src/app/dashboard/installation/connection-qr.tsx`
- Modify: `apps/web/src/components/dashboard/navigation.ts`
- Modify: `apps/web/src/components/dashboard/navigation.test.ts`

**Interfaces:**
- Consumes: runtime public config, `INSTALLATION_ID`, `INSTALLATION_NAME`, and `APP_VERSION`.
- Produces: `InstallationManifestV1 = { prefix: "EKIPLE-CONNECTION", version: 1, installationId, installationName, apiOrigin, supabaseOrigin, publishableKey, serverVersion }` and `GET /api/v1/installation/manifest`.

- [ ] **Step 1: Write contract tests**

Accept valid HTTPS public manifests and explicit `http://` private IPv4/`.local` LAN manifests; reject credentials in URLs, unknown keys, secret/service-role key shapes, loopback supplied as public mode, wrong prefix/version, invalid UUID, and unsupported server version.

- [ ] **Step 2: Run contract tests and verify failure**

Run: `pnpm --filter @workforce/contracts test -- src/installation.test.ts`

Expected: FAIL because the schema does not exist.

- [ ] **Step 3: Implement schema and manifest builder**

Export `installationManifestV1Schema`, `parseInstallationManifest(value)`, and `isCompatibleServerVersion(clientVersion, serverVersion)`; keep compatibility rule SemVer-major equality for v1.

- [ ] **Step 4: Implement endpoint and owner QR page**

Endpoint returns only fields in `InstallationManifestV1` and `cache-control: no-store`. Owner page serializes the manifest with its distinct `EKIPLE-CONNECTION:` prefix and offers copy/manual values; it must not render server secrets.

- [ ] **Step 5: Run contract/web tests**

Run: `pnpm --filter @workforce/contracts test && pnpm --filter @workforce/web test -- src/lib/installation src/app/api/v1/installation/manifest`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/contracts apps/web/src/lib/installation apps/web/src/app/api/v1/installation/manifest apps/web/src/app/dashboard/installation apps/web/src/components/dashboard
git commit -m "feat: publish safe mobile connection manifests"
```

### Task 4: Convert the Android App to Runtime Server Selection

**Files:**
- Create: `apps/mobile/src/lib/installation-config.ts`
- Create: `apps/mobile/src/lib/installation-config.test.ts`
- Modify: `apps/mobile/src/lib/supabase.ts`
- Create: `apps/mobile/src/lib/supabase.test.ts`
- Modify: `apps/mobile/src/lib/api.ts`
- Create: `apps/mobile/src/features/connection/ConnectionScreen.tsx`
- Create: `apps/mobile/src/features/connection/connection-qr.ts`
- Create: `apps/mobile/src/features/connection/connection-qr.test.ts`
- Modify: `apps/mobile/App.tsx`
- Modify: `apps/mobile/src/features/auth/LoginScreen.tsx`
- Modify: `apps/mobile/src/features/auth/ActivationScreen.tsx`
- Modify: `apps/mobile/src/features/session/LeaveScreen.tsx`
- Modify: `apps/mobile/src/features/session/ProfileScreen.tsx`
- Modify: `apps/mobile/src/features/session/SessionScreen.tsx`
- Modify: `apps/mobile/.env.example`

**Interfaces:**
- Consumes: `InstallationManifestV1` from Task 3 and device local storage key `ekiple.installation.v1`.
- Produces: `loadInstallationConfig(): InstallationManifestV1 | null`, `saveInstallationConfig(manifest): void`, `clearInstallationConfig(): Promise<void>`, `getSupabaseClient(): SupabaseClient<Database>`, and `getApiOrigin(): string`.

- [ ] **Step 1: Write storage and QR parsing tests**

Test valid QR/manual configuration, malformed JSON, attendance/activation QR prefixes, public HTTP rejection, LAN warning requirement, secret-shaped value rejection, persistence across reload, and clear operation.

- [ ] **Step 2: Run tests and verify failure**

Run: `pnpm --filter @workforce/mobile test -- src/lib/installation-config.test.ts src/features/connection/connection-qr.test.ts`

Expected: FAIL because runtime configuration modules do not exist.

- [ ] **Step 3: Implement runtime store and replace global environment clients**

Create and cache a Supabase client per `installationId`; throw `INSTALLATION_NOT_CONFIGURED` before connection. Replace all direct `supabase` constant imports and `EXPO_PUBLIC_API_URL` reads with `getSupabaseClient()`/`getApiOrigin()`.

- [ ] **Step 4: Build the connection screen**

Offer QR scan and manual server URL. Fetch `/api/v1/installation/manifest`, validate it, show hostname/TLS/installation name for confirmation, and only then persist. Do not show Login/Activation until configuration succeeds.

- [ ] **Step 5: Add reset-server behavior to Profile**

Sign out first, clear local auth/config, return to `ConnectionScreen`, and require confirmation that locally stored session data will be removed.

- [ ] **Step 6: Run mobile tests and type checks**

Run: `pnpm --filter @workforce/mobile test && pnpm --filter @workforce/mobile typecheck && rg "EXPO_PUBLIC_(API_URL|SUPABASE)" apps/mobile/src`

Expected: tests/typecheck PASS and `rg` returns no matches.

- [ ] **Step 7: Commit**

```bash
git add apps/mobile
git commit -m "feat: connect mobile app to any Ekiple server"
```

### Task 5: Assemble the Pinned Production Compose Appliance

**Files:**
- Create: `deploy/windows/compose.yaml`
- Create: `deploy/windows/compose.public.yaml`
- Create: `deploy/windows/config/gateway.yml`
- Create: `deploy/windows/config/supabase/.gitkeep`
- Create: `deploy/windows/env.template`
- Create: `deploy/windows/versions.json`
- Create: `deploy/windows/README-KURULUM.txt`
- Create: `deploy/windows/tests/compose.test.mjs`
- Modify: `deploy/self-host.env.example`
- Modify: `docs/self-hosting.md`
- Modify: `package.json`

**Interfaces:**
- Consumes: generated `.env.installation`, protected secret file paths, persistent `data/` and `backups/`, and pinned image digests from `versions.json`.
- Produces: Compose profiles `lan` and `public`; health endpoints for web, Auth, REST, Storage, Realtime, Postgres, and worker.

- [ ] **Step 1: Write Compose static tests**

Assert all images are digest-pinned, Postgres/Studio/Docker sockets are not publicly published, persistent data paths are under the selected install data directory, demo seed is absent, secrets are file/env references rather than literals, worker is single-instance, public profile includes tunnel/gateway, and health checks cover every required service.

- [ ] **Step 2: Run tests and verify failure**

Run: `node --test deploy/windows/tests/compose.test.mjs`

Expected: FAIL because the appliance files do not exist.

- [ ] **Step 3: Vendor and adapt the official Supabase self-host Compose configuration**

Pin each upstream image digest and record source version/date in `versions.json`. Add the Ekiple web/worker image placeholder `${EKIPLE_IMAGE_DIGEST}` and route browser/Auth/REST/Storage/Realtime traffic through the gateway with explicit CORS, redirect, WebSocket, and upload settings.

- [ ] **Step 4: Define LAN and public profiles**

LAN binds only selected private interfaces and warns on HTTP. Public mode requires panel/auth HTTPS hostnames plus Cloudflare tunnel token file; no router port or admin service is exposed.

- [ ] **Step 5: Validate rendered Compose and smoke-start locally**

Run: `pnpm windows:compose:test && docker compose --env-file deploy/windows/test.env -f deploy/windows/compose.yaml config`

Expected: static tests PASS and Compose renders without unresolved variables. With test secrets, all required health checks become healthy and the database contains zero organizations.

- [ ] **Step 6: Commit**

```bash
git add deploy/windows deploy/self-host.env.example docs/self-hosting.md package.json
git commit -m "feat: add pinned Windows production appliance"
```

### Task 6: Implement the Resumable One-Click Windows Installer

**Files:**
- Create: `deploy/windows/Kurulumu Baslat.bat`
- Create: `deploy/windows/Ekiple-Yonetim.ps1`
- Create: `deploy/windows/modules/Ekiple.Install.psm1`
- Create: `deploy/windows/modules/Ekiple.Secrets.psm1`
- Create: `deploy/windows/modules/Ekiple.Health.psm1`
- Create: `deploy/windows/tests/Ekiple.Install.Tests.ps1`
- Create: `deploy/windows/tests/Ekiple.Secrets.Tests.ps1`
- Create: `deploy/windows/tests/Ekiple.Health.Tests.ps1`
- Create: `.github/workflows/windows-installer-ci.yml`

**Interfaces:**
- Consumes: ZIP contents from Task 5, selected mode/directories/hostnames/token-file, and Docker Desktop/winget/WSL host capabilities.
- Produces: `Install-Ekiple`, `Resume-EkipleInstall`, `New-EkipleSecrets`, `New-EkipleBootstrapLink`, and state file `%ProgramData%\Ekiple\install-state.json` with no raw secrets.

- [ ] **Step 1: Write Pester prerequisite/state-machine tests**

Mock OS, architecture, RAM, disk, virtualization, WSL, winget, Docker, ports, reboot, and Docker-login states. Assert unsupported platforms fail before writes; accepted prerequisites advance named checkpoints; rerun resumes the last incomplete checkpoint and never regenerates an existing secret set.

- [ ] **Step 2: Run Pester and verify failure**

Run: `Invoke-Pester deploy/windows/tests -CI`

Expected: FAIL because modules/functions do not exist.

- [ ] **Step 3: Implement secure secret generation and ACLs**

Use `RandomNumberGenerator`, generate independent database/JWT/dashboard/QR/internal-job/bootstrap values, write protected env/secret files with explicit local Administrators/SYSTEM/current-user ACLs, hash bootstrap tokens before database insertion, and redact all command output.

- [ ] **Step 4: Implement the checkpointed installer**

Check prerequisites → optionally invoke `winget` for Docker Desktop → pause for reboot/license/login → choose directories/mode → generate config → pull digest-pinned images → start database → apply migrations → issue bootstrap token → start/health-check services → register startup scheduled task → open setup URL and connection QR. Every external command checks exit code and records only successful checkpoints.

- [ ] **Step 5: Implement health and public-topology acceptance**

Require Auth, REST, Storage upload/download, Realtime WebSocket, web, database, and worker checks; public mode is not marked ready unless HTTPS hostnames and callbacks/CORS succeed.

- [ ] **Step 6: Add Windows CI**

Run Pester on `windows-latest`, lint/parse every PowerShell file, verify batch launcher paths with spaces, and retain no generated secret artifacts.

- [ ] **Step 7: Verify installer tests**

Run: `Invoke-Pester deploy/windows/tests -CI`

Expected: all tests PASS, including reboot/login resume and secret redaction.

- [ ] **Step 8: Commit**

```bash
git add deploy/windows .github/workflows/windows-installer-ci.yml
git commit -m "feat: add resumable Windows installer"
```

### Task 7: Implement Lifecycle, Backup, Restore, Update, and Recovery Commands

**Files:**
- Modify: `deploy/windows/Ekiple-Yonetim.ps1`
- Create: `deploy/windows/modules/Ekiple.Operations.psm1`
- Create: `deploy/windows/tests/Ekiple.Operations.Tests.ps1`
- Create: `deploy/windows/tools/update-manifest.schema.json`
- Modify: `deploy/windows/README-KURULUM.txt`

**Interfaces:**
- Consumes: installed state, Compose project, protected secrets, signed/checksummed release update manifest, and chosen backup path.
- Produces: `Get-EkipleStatus`, `Start-Ekiple`, `Stop-Ekiple`, `Backup-Ekiple`, `Restore-Ekiple`, `Update-Ekiple`, `New-EkipleOwnerRecoveryLink`, `Export-EkipleDiagnostics`, and `Uninstall-Ekiple`.

- [ ] **Step 1: Write operations tests**

Cover status/start/stop; encrypted or ACL-protected database+Storage+metadata backup; restore into a clean temporary target; pre-update backup; checksum/digest validation; web-image rollback without reverse migration; disk-full/registry-unavailable/migration-failure behavior; redacted diagnostics; recovery link expiry/replay; uninstall preserving data by default and requiring typed confirmation for data deletion.

- [ ] **Step 2: Run tests and verify failure**

Run: `Invoke-Pester deploy/windows/tests/Ekiple.Operations.Tests.ps1 -CI`

Expected: FAIL because operations are not implemented.

- [ ] **Step 3: Implement non-destructive operations first**

Add status, start/stop/restart, bounded/redacted logs, QR display, recovery-link creation, diagnostics, and backup with a manifest containing app/schema/image versions and checksums.

- [ ] **Step 4: Implement restore and update boundaries**

Restore only after manifest/checksum validation into stopped services; update only after successful backup and free-space check. Preserve the old Compose/image metadata until post-update health passes; never claim database rollback after forward migrations.

- [ ] **Step 5: Implement safe uninstall**

Remove startup task/containers/config by default while retaining data/backups. A separate `-DeleteData` path must resolve and display exact paths, reject broad/root targets, and require a second explicit confirmation.

- [ ] **Step 6: Run operations and full PowerShell tests**

Run: `Invoke-Pester deploy/windows/tests -CI`

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add deploy/windows
git commit -m "feat: manage Windows installation lifecycle"
```

### Task 8: Configure the Signed Generic APK Build

**Files:**
- Replace: `apps/mobile/app.json` with `apps/mobile/app.config.ts`
- Create: `apps/mobile/eas.json`
- Modify: `apps/mobile/package.json`
- Create: `scripts/release/verify-apk.mjs`
- Create: `scripts/release/verify-apk.test.mjs`

**Interfaces:**
- Consumes: release version, Expo owner/project ID supplied by CI, and EAS-managed Android signing credentials.
- Produces: Android package `com.ekiple.app`, APK profile `production-apk`, and `verifyApk({ path, expectedPackage, expectedVersion }): Promise<void>`.

- [ ] **Step 1: Write app-config and APK verification tests**

Assert package ID `com.ekiple.app`, version/tag equality, stable scheme, camera permission, `android.buildType="apk"`, no installation URL/key in Expo public config, and rejection when package/signature/version differ from the release metadata.

- [ ] **Step 2: Run tests and verify failure**

Run: `node --test scripts/release/verify-apk.test.mjs`

Expected: FAIL because EAS/config/verification files do not exist.

- [ ] **Step 3: Implement dynamic Expo config and EAS profile**

Read only non-secret `EXPO_PROJECT_ID`, `EXPO_OWNER`, and release version; do not include server URL, publishable key, service key, or signing material in repository config.

- [ ] **Step 4: Implement APK metadata/signature verification wrapper**

Use Android build tools available in CI to inspect package/version/signing certificate; compare certificate fingerprint with protected release metadata and print no keystore credentials.

- [ ] **Step 5: Run mobile and release tests**

Run: `pnpm --filter @workforce/mobile test && pnpm --filter @workforce/mobile typecheck && node --test scripts/release/verify-apk.test.mjs`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/mobile scripts/release
git commit -m "build: configure generic signed Android APK"
```

### Task 9: Build Reproducible Windows ZIP and Release Checksums

**Files:**
- Create: `scripts/release/build-windows-zip.mjs`
- Create: `scripts/release/build-windows-zip.test.mjs`
- Create: `scripts/release/checksums.mjs`
- Create: `scripts/release/checksums.test.mjs`
- Modify: `package.json`
- Modify: `.gitignore`

**Interfaces:**
- Consumes: SemVer `vX.Y.Z`, Task 5–7 appliance files, migrations, LICENSE, and pinned image metadata.
- Produces: `dist/Ekiple-Windows-x64-vX.Y.Z.zip` with one `Ekiple/` root and `dist/SHA256SUMS.txt` covering ZIP and APK.

- [ ] **Step 1: Write archive manifest tests**

Assert exact required paths, CRLF compatibility for `.bat/.ps1/.txt`, version metadata equality, deterministic sorted entries/timestamps, and absence of `.env`, volumes, backups, demo seed, tokens, keys, credentials, `node_modules`, and source-only files.

- [ ] **Step 2: Run tests and verify failure**

Run: `node --test scripts/release/build-windows-zip.test.mjs scripts/release/checksums.test.mjs`

Expected: FAIL because builders do not exist.

- [ ] **Step 3: Implement deterministic ZIP builder**

Copy an explicit allowlist into a temporary staging directory, inject version/image manifest, normalize Windows text files, create the archive, inspect it again against the denylist, and remove staging data.

- [ ] **Step 4: Implement checksums**

Generate lowercase SHA-256 entries for exactly the Windows ZIP and Android APK; verification mode must fail on missing, extra, or mismatched files.

- [ ] **Step 5: Build and verify local artifacts**

Run: `pnpm release:windows -- --version v0.1.0 && pnpm release:checksums -- --verify`

Expected: archive tests PASS and `dist/` contains the correctly named ZIP/checksum file with no secret-like content.

- [ ] **Step 6: Commit**

```bash
git add scripts/release package.json .gitignore
git commit -m "build: package Windows release artifacts"
```

### Task 10: Automate GHCR, APK, ZIP, and GitHub Release Publishing

**Files:**
- Create: `.github/workflows/release.yml`
- Create: `scripts/release/validate-release.mjs`
- Create: `scripts/release/validate-release.test.mjs`
- Modify: `.github/workflows/ci.yml`

**Interfaces:**
- Consumes: protected `production-release` GitHub Environment, GHCR permissions, Expo/EAS token/project identity, Android certificate fingerprint, and a `vX.Y.Z` tag.
- Produces: digest-pinned GHCR web/worker image and a GitHub Release containing exactly the ZIP, APK, checksums, and generated notes.

- [ ] **Step 1: Write release workflow validation tests**

Assert tag-only trigger, environment protection, least-privilege permissions, `pnpm check`/pgTAP/E2E gates before publish, immutable image digest capture, APK verification, ZIP build after digest capture, checksum verification, artifact-name/version equality, and no release creation on any failed prerequisite.

- [ ] **Step 2: Run tests and verify failure**

Run: `node --test scripts/release/validate-release.test.mjs`

Expected: FAIL because the workflow does not exist.

- [ ] **Step 3: Implement release workflow**

Build and push the image once, pass its digest through signed workflow artifacts, invoke EAS `production-apk`, download/rename/verify the APK, build the Windows ZIP, generate checksums, scan artifacts for secret patterns, then create the GitHub Release. Pin all action versions.

- [ ] **Step 4: Add release validation to normal CI**

Run static workflow/archive/config tests without release secrets on every pull request.

- [ ] **Step 5: Verify local gates**

Run: `node --test scripts/release/*.test.mjs && pnpm check && pnpm db:test`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add .github/workflows scripts/release
git commit -m "ci: publish Windows and Android releases"
```

### Task 11: Document Downloads, Installation, and Operational Limits

**Files:**
- Modify: `README.md`
- Modify: `docs/README.md`
- Modify: `docs/self-hosting.md`
- Create: `docs/windows-installation.md`
- Create: `docs/release-operations.md`

**Interfaces:**
- Consumes: release artifact names and behaviors from Tasks 5–10.
- Produces: one-click Windows download/APK links and operator runbooks.

- [ ] **Step 1: Extend release documentation tests**

Assert README links to `/releases/latest/download/` assets, states Windows 10/11 x64 only, explains Docker/WSL/resource requirements, distinguishes live demo from clean install, explains SmartScreen/SHA-256, and documents that mobile data requires configured public HTTPS.

- [ ] **Step 2: Write user and maintainer documentation**

Cover install/resume, LAN/public mode, Cloudflare/domain prerequisites, first-owner link/recovery, phone connection QR, backup/restore/update/uninstall, logs/diagnostics, Docker Desktop licensing/login, unsigned Windows warning, APK sideload/update, and release secret rotation.

- [ ] **Step 3: Run formatting and link checks**

Run: `pnpm format:check && node --test scripts/release/*.test.mjs`

Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add README.md docs scripts/release
git commit -m "docs: publish Windows and Android downloads"
```

### Task 12: End-to-End Release Acceptance

**Files:**
- Modify: `docs/release-operations.md`

**Interfaces:**
- Consumes: Tasks 1–11 and clean Windows 10/11 x64 VMs plus an Android test device/emulator.
- Produces: documented acceptance results and release go/no-go evidence.

- [ ] **Step 1: Run repository gates**

Run: `pnpm db:reset && pnpm db:verify-clean && pnpm db:test && pnpm check && pnpm e2e && node --test deploy/windows/tests/compose.test.mjs scripts/release/*.test.mjs`

Expected: all gates PASS and the clean database contains no tenant/demo data.

- [ ] **Step 2: Test fresh Windows 10 and 11 installs**

Exercise no-Docker, existing-Docker, WSL/reboot, Docker license/login, paths with spaces, LAN mode, public HTTPS mode, registry outage/resume, and restart auto-start. Verify no host Node/pnpm installation and no secret leakage.

- [ ] **Step 3: Test onboarding and recovery**

Interrupt first-owner creation after Auth creation, retry successfully, reject token replay/expiry, create one company, add users through product flows, then recover OWNER access without changing business data.

- [ ] **Step 4: Test APK install and upgrade**

Install the release APK, connect by QR/manual URL to two separate installations, reject wrong QR/HTTP-public/incompatible versions, exercise login/activation/attendance/document/leave, reset connection, and upgrade over the prior APK with the same package/signing identity.

- [ ] **Step 5: Test backup, restore, update, and removal**

Restore database plus Storage into a clean installation, simulate failed update after migration/image phases, verify documented rollback boundary, remove services while retaining data, and separately verify guarded data deletion against a disposable test path.

- [ ] **Step 6: Validate release assets and SmartScreen guidance**

Verify ZIP/APK checksums, APK certificate/package/version, archive denylist, GitHub links, and the unsigned launcher experience on clean Windows VMs.

- [ ] **Step 7: Record results and commit**

```bash
git add docs/release-operations.md
git commit -m "docs: record Windows release acceptance"
```
