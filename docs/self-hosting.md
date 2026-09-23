# On-premise self-hosting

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
GOTRUE_URI_ALLOW_LIST=https://panel.example.com/**,calisan-yonetimi://auth/callback
```

Application build/runtime values:

```env
# Web browser bundle and server
NEXT_PUBLIC_SUPABASE_URL=https://auth.example.com
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=replace-with-publishable-key
SUPABASE_SECRET_KEY=replace-with-secret-key
APP_URL=https://panel.example.com
QR_SIGNING_SECRET=replace-with-random-32-byte-secret
INTERNAL_JOB_SECRET=replace-with-a-different-random-32-byte-secret

# Mobile build
EXPO_PUBLIC_SUPABASE_URL=https://auth.example.com
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=replace-with-publishable-key
EXPO_PUBLIC_API_URL=https://panel.example.com
```

`SUPABASE_SECRET_KEY`, tunnel credentials, database passwords, and signing
secrets are server-only and must never be added to a mobile build or committed.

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

- Schedule encrypted PostgreSQL backups to storage outside the business PC.
- Perform and document a restore drill before treating the installation as live.
- Start the database, web app, tunnel, and missing-checkout scheduler as managed
  services after reboot.
- Monitor tunnel health, free disk space, backup age, and certificate/hostname
  availability.
- Keep a recovery copy of secrets outside the repository and rotate any secret
  suspected of exposure.

## Acceptance checklist

- `https://panel.example.com/login` loads over mobile data.
- `https://auth.example.com/auth/v1/health` responds successfully.
- A new employee activates through QR without an email inbox.
- Reusing or regenerating the same activation QR is rejected.
- A mobile-data attendance scan reaches the API and preserves branch scope.
- Turning off the business PC makes the service unavailable as expected.
- A database backup can be restored into a clean installation.

Reference configuration is based on the official Supabase self-hosting/Auth URL
guidance and Cloudflare Tunnel ingress model. Re-check their current deployment
documentation before a public installation.

- [Supabase self-hosting with Docker](https://supabase.com/docs/guides/self-hosting/docker)
- [Supabase self-hosted Auth configuration](https://supabase.com/docs/guides/self-hosting/auth/config)
- [Cloudflare Tunnel deployment](https://developers.cloudflare.com/tunnel/)
