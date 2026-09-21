# Web Administration Panel

Next.js App Router application for owner and manager workflows. Route Handlers
will also expose the authenticated REST API used by the Expo application.

Run commands from the repository root:

```bash
pnpm dev:web
pnpm --filter @workforce/web lint
pnpm --filter @workforce/web typecheck
pnpm --filter @workforce/web build
```

Business features have not been implemented yet. See the repository-level
`docs/` directory for accepted product and architecture decisions.
