# Workforce Management Platform

Production-oriented, open-source workforce management and employee attendance
platform for small businesses. The V1 product language is Turkish.

> Status: authentication and tenant-isolation foundation. Branch, employee,
> shift, QR, and attendance modules have not been implemented yet.

## Planned stack

- Next.js App Router and Route Handlers
- Expo / React Native
- TypeScript
- Supabase PostgreSQL and Auth
- Tailwind CSS and shadcn/ui
- Zod
- Vitest and Playwright
- pnpm workspaces

## Documentation

The accepted product and architecture decisions are indexed in
[`docs/README.md`](docs/README.md). The phased implementation roadmap is in
[`docs/implementation-plan.md`](docs/implementation-plan.md).

## Prerequisites

- Node.js 22.20.0
- pnpm 12.5.1
- Docker Desktop for the local Supabase stack

## Development

```bash
pnpm install
pnpm supabase:start
pnpm dev:web
pnpm dev:mobile
```

Copy the environment examples to ignored app-local files, then replace the
public-key placeholders with the local `PUBLISHABLE_KEY`:

```text
apps/web/.env.example    -> apps/web/.env.local
apps/mobile/.env.example -> apps/mobile/.env.local
```

The local key is shown by:

```bash
pnpm exec supabase status -o env
```

The synthetic local demo account is:

- E-mail: `owner@demo.local`
- Password: `CalisanDemo!2026`

These credentials belong only to disposable local seed data and must never be
used in a deployed environment.

Run the complete local quality gate with:

```bash
pnpm check
```

The current implementation intentionally contains no branch, employee, shift,
QR, or attendance behavior.

## Security

Do not commit `.env` files, access tokens, Supabase service-role keys, QR
secrets, or demo credentials. Security reporting guidance will be added before
the first public release.
