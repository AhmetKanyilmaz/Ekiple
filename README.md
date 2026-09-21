# Workforce Management Platform

Production-oriented, open-source workforce management and employee attendance
platform for small businesses. The V1 product language is Turkish.

> Status: repository foundation only. Business features and database migrations
> have not been implemented yet.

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
- Docker Desktop for the later local Supabase phase

## Development

```bash
pnpm install
pnpm dev:web
pnpm dev:mobile
```

Run the complete local quality gate with:

```bash
pnpm check
```

This foundation intentionally contains no business schema, attendance logic,
or product screens yet.

## Security

Do not commit `.env` files, access tokens, Supabase service-role keys, QR
secrets, or demo credentials. Security reporting guidance will be added before
the first public release.
