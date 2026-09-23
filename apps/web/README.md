# Web Administration Panel

Next.js App Router application for owner/manager workflows and the authenticated
REST API used by the Expo application and QR display browsers.

Run commands from the repository root:

```bash
pnpm dev:web
pnpm --filter @workforce/web lint
pnpm --filter @workforce/web typecheck
pnpm --filter @workforce/web build
```

The app includes organization-scoped management, branch/employee assignments,
shift scheduling, QR display pairing, attendance commands, corrections,
notifications, dashboards, reports, and CSV export. See the repository-level
`docs/` directory for product, security, and architecture decisions.
