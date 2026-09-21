# Contributing

The project is currently in its foundation phase. Before contributing, read:

- [`docs/product-requirements.md`](docs/product-requirements.md)
- [`docs/architecture.md`](docs/architecture.md)
- [`docs/authorization.md`](docs/authorization.md)
- [`docs/implementation-plan.md`](docs/implementation-plan.md)

## Working principles

- Keep changes small and reviewable.
- Preserve tenant and branch isolation.
- Add tests for business invariants before or with implementation.
- Keep source identifiers and technical comments in English.
- Keep all V1 user-facing content in Turkish.
- Never commit secrets or real employee data.
- Update the relevant design document when behavior changes.

## Local verification

Install dependencies with `pnpm install`, then run `pnpm check` before opening
a pull request. This executes formatting, lint, type checking, unit tests, and
the production build.
