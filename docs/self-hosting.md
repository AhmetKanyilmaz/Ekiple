# On-premise self-hosting

## Temiz kurulum ve canlı demo ayrımı

Kendi işletmenizin kurulumu `DEMO_MODE=false` ile çalışır. Migration'lar ve
varsayılan reset temiz başlar; şirket, kullanıcı veya demo verisi oluşturmaz.
Normal kurulum `supabase/demo/seed.sql` dosyasını yüklemez. Hazır demo hesabı veya
ortak parola yoktur; mevcut kaynak kod kurulumunda ilk owner aşağıdaki kayıt
akışını kullanır.

[Canlı Demo](../README.md#canlı-demo) ayrı ve paylaşılan sentetik bir ortamdır;
saatlik sıfırlanır ve gerçek veri için kullanılamaz. URL ve yayımlanmış giriş
yönergesi Task 8 kabulü ile dış dağıtım yetkisi tamamlanana kadar hazır değildir.
Demo seed/reset işlerini gerçek işletme veritabanınıza bağlamayın.

[Windows ZIP ve Android APK](../README.md#windows-zip-ve-android-apk) bölümü
gelecekteki release varlıklarının şablonlarını içerir. Planlanan Windows paketi
de temiz başlayacak; ilk owner genel kayıt yerine kurucunun tek kullanımlık
kurulum bağlantısıyla oluşturulacak. Aşağıdaki kaynak kod/sunucu işletim
yönergeleri, henüz yayımlanmamış Windows kurucusunun kullanım kılavuzu değildir.

### Yalnız demo dağıtımında kullanılan ayarlar

Normal kurulumda `.env.example` ve `apps/web/.env.example` içindeki
`DEMO_MODE=false` değerini koruyun. Ayrı demo web deployment'ında `DEMO_MODE`
etkinleştirilir ve `DEMO_OWNER_USER_ID` sunucu ortamında tanımlanır. Reset işi için
GitHub `public-demo` environment'ında yalnız şu adlar kullanılır; değer veya
secret bu belgede verilmez:

- Environment variables: `DEMO_SUPABASE_URL`, `DEMO_OWNER_EMAIL`.
- Environment secrets: `DEMO_PROJECT_REF`, `EXPECTED_DEMO_PROJECT_REF`,
  `PRODUCTION_PROJECT_REF`, `DEMO_DATABASE_URL`, `DEMO_SERVICE_ROLE_KEY`,
  `DEMO_OWNER_PASSWORD`.

Hedef doğrulama, saatlik reset, Auth/Storage uzlaştırma ve hata sonrası tekrar
çalıştırma için [demo operasyon kılavuzuna](demo-operations.md) bakın. Bu değerler
normal self-host ortamına, istemci bundle'ına, APK'ya veya release ZIP'ine konmaz.

## Supported topology

The business computer is the server. Cloudflare Tunnel provides stable HTTPS
reachability without opening inbound router ports:

```text
Employee phone (Wi-Fi or mobile data)
                  |
              HTTPS edge
            /            \
 panel.example.com    auth.example.com
         |                    |
 Next.js :3000       Supabase gateway :55321
            \          /
             business PC
```

Use a domain controlled by the operator and two stable hostnames. The tunnel
is transport only; organization, role, branch, QR, and attendance authorization
continues to be enforced by the application and PostgreSQL RLS.

## Production boundary

`supabase start` is a local-development stack and must not be exposed as a
production service. A real installation must use the official self-hosted
Supabase Docker deployment, unique generated secrets, persistent volumes, and
tested backups. Configure these public URLs in the self-hosted stack:

```env
SUPABASE_PUBLIC_URL=https://auth.example.com
API_EXTERNAL_URL=https://auth.example.com/auth/v1
SITE_URL=https://panel.example.com
ADDITIONAL_REDIRECT_URLS=https://panel.example.com/**,calisan-yonetimi://auth/callback
DISABLE_SIGNUP=false
ENABLE_EMAIL_SIGNUP=true
ENABLE_EMAIL_AUTOCONFIRM=false
```

Application runtime values:

```env
# Web server (public values are exposed through runtime configuration)
DEMO_MODE=false
SUPABASE_INTERNAL_URL=http://gateway:8000
SUPABASE_PUBLIC_URL=https://auth.example.com
SUPABASE_PUBLISHABLE_KEY=replace-with-publishable-key
SUPABASE_SECRET_KEY=replace-with-secret-key
APP_URL=https://panel.example.com
QR_SIGNING_SECRET=replace-with-random-32-byte-secret
INTERNAL_JOB_SECRET=replace-with-a-different-random-32-byte-secret

```

The mobile app receives the installation's public connection information from
its QR code or server URL; it does not embed these values during the build.

`SUPABASE_SECRET_KEY`, tunnel credentials, database passwords, and signing
secrets are server-only and must never be added to a mobile build or committed.

Email invitations and verification require a production SMTP provider. Configure
`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`,
`SMTP_ADMIN_EMAIL`, and `SMTP_SENDER_NAME` in the self-hosted Supabase
environment. Add bot protection/edge rate limits before opening registration to
the public internet. Employees continue to use the one-time QR flow below and
do not need an email inbox.

## Owner self-registration

1. The owner opens `/register` and enters the company name, personal name,
   email address, and a strong password.
2. Supabase Auth sends the verification message through the configured SMTP
   provider.
3. The verification callback creates the organization and active `OWNER`
   membership atomically from the authenticated user identity.
4. Client-supplied user, organization, and role identifiers are never accepted.

## Employee onboarding without email

1. An owner or authorized manager creates the employee.
2. The server creates an unconfirmed Supabase Auth identity and an `INVITED`
   organization membership.
3. The administration panel displays a 256-bit activation QR valid for 24 hours.
4. Only the SHA-256 token digest is stored. Issuing another QR revokes the old
   one and every issuance/revocation/use is audited without logging the token.
5. The employee scans the QR in the mobile app and chooses a strong password.
6. The server atomically claims the token, confirms the Auth identity, activates
   the membership, and consumes the token. It cannot be replayed.

The QR may be downloaded and transferred through a separately authenticated
channel when the employee is remote. Treat an unused QR like a temporary
password; revoke/regenerate it if disclosure is suspected.

## Tunnel setup

1. Add the operator's domain to Cloudflare and create a remotely managed tunnel.
2. Route `panel.example.com` to `http://127.0.0.1:3000`.
3. Route `auth.example.com` to the local Supabase gateway. The development port
   is `55321`; use the gateway port chosen by the production self-host stack.
4. Install `cloudflared` as a system service using the one-time command shown by
   the dashboard. Store its token outside the repository.
5. Configure the URL/environment values above and rebuild both clients.
6. Confirm that the phone can load both HTTPS hosts over mobile data.

Do not publish Studio, Mailpit, PostgreSQL, or Docker management endpoints. Add
edge rate limits for authentication and public activation endpoints. The PC
must remain powered, patched, connected, and protected by disk encryption.

## Backups and operations

### One-minute maintenance worker

Shift reminders, no-show detection, missing-checkout detection, document-expiry
alerts, and optional push delivery are run by the portable maintenance command:

```powershell
pnpm jobs:run
```

Set `INTERNAL_JOB_BASE_URL` to the public or container-reachable web origin and
set `INTERNAL_JOB_SECRET` to the same server-only value used by Next.js. Generate
that value outside the repository; for example:

```powershell
[Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32)).ToLower()
```

On Windows Task Scheduler, create a task under the service account, trigger it
daily, repeat it every **1 minute** indefinitely, and use:

```text
Program: C:\Program Files\nodejs\corepack.cmd
Arguments: pnpm jobs:run
Start in: C:\path\to\ekiple
```

Configure “do not start a new instance” for overlapping runs and restart the
task after failure. Store the two environment values in the service account's
protected environment, not in the task arguments or repository.

For Docker Compose, run the same application image as a dedicated worker. The
production image contains the dependency-free Node runner. Start each run on a
wall-clock minute boundary so job execution time does not accumulate into gaps:

```yaml
services:
  maintenance-worker:
    image: ekiple-web:local
    restart: unless-stopped
    env_file: .env.production
    command:
      - sh
      - -c
      - while true; do node scripts/run-maintenance-jobs.mjs; sleep $((60 - $(date +%s) % 60)); done
```

Use a Docker secret or protected host environment for `INTERNAL_JOB_SECRET` in
production. The jobs are idempotent, but a single worker per installation keeps
operations and logs easier to understand.

### Optional phone push notifications

In-app notifications work without Expo credentials. Phone push delivery is
enabled only when the server has `EXPO_ACCESS_TOKEN` and the native mobile build
has an Expo `extra.eas.projectId`. Android Expo Go does not support remote push;
use a development/native Android build. iOS likewise requires a correctly
signed native build and Apple push credentials. Permission is requested only
after the employee taps **Telefon bildirimlerini aç**; denial does not disable
the in-app notification list.

- Schedule encrypted PostgreSQL backups to storage outside the business PC.
- Perform and document a restore drill before treating the installation as live.
- Start the database, web app, tunnel, and one-minute maintenance worker as
  managed services after reboot.
- Monitor tunnel health, free disk space, backup age, and certificate/hostname
  availability.
- Keep a recovery copy of secrets outside the repository and rotate any secret
  suspected of exposure.

## Acceptance checklist

- `https://panel.example.com/login` loads over mobile data.
- `https://auth.example.com/auth/v1/health` responds successfully.
- A new employee activates through QR without an email inbox.
- A new owner verifies an email and receives exactly one owner organization.
- Reusing or regenerating the same activation QR is rejected.
- A mobile-data attendance scan reaches the API and preserves branch scope.
- A document upload is private, a manager can open it only while authorized,
  and the mobile app opens a freshly generated HTTPS download URL.
- Turning off the business PC makes the service unavailable as expected.
- A database backup can be restored into a clean installation.

Reference configuration is based on the official Supabase self-hosting/Auth URL
guidance and Cloudflare Tunnel ingress model. Re-check their current deployment
documentation before a public installation.

- [Supabase self-hosting with Docker](https://supabase.com/docs/guides/self-hosting/docker)
- [Supabase self-hosted Auth configuration](https://supabase.com/docs/guides/self-hosting/auth/config)
- [Cloudflare Tunnel deployment](https://developers.cloudflare.com/tunnel/)
