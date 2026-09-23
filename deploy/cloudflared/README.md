# Cloudflare Tunnel deployment

This directory documents the HTTPS edge for an on-premise installation where
the business computer remains the application server. The tunnel exposes only:

- `panel.example.com` → Next.js on `127.0.0.1:3000`
- `auth.example.com` → the Supabase API gateway on `127.0.0.1:55321`

Never publish PostgreSQL, Supabase Studio, Mailpit, Docker, or the operating
system's remote-management ports.

Cloudflare currently recommends remotely managed tunnels for ordinary
deployments. Create the tunnel in the dashboard, add the two public hostnames,
and store its token in `TUNNEL_TOKEN` (or preferably a protected file referenced
by `TUNNEL_TOKEN_FILE`). Run `pnpm tunnel:start` for an interactive check, then
install the dashboard-generated `cloudflared` service on the business computer.
`config.yml.example` records the equivalent locally managed ingress rules for
advanced operators.

The stable public hostnames must be configured before building the web/mobile
clients. See [`docs/self-hosting.md`](../../docs/self-hosting.md) for the full
environment mapping, Supabase Auth URLs, backups, and acceptance checks.

Do not use a Quick Tunnel for a business installation. Its random hostname is
temporary and would invalidate installed mobile configuration and Auth URLs.
