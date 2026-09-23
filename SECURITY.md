# Security Policy

## Reporting a vulnerability

Do not open a public issue for a suspected vulnerability. Use GitHub's private
security advisory flow for this repository. If that channel is not available,
contact the repository owner privately and include the affected version,
reproduction steps, impact, and any suggested mitigation.

Do not include real employee data, production credentials, QR tokens, session
tokens, or service-role keys in a report. Use synthetic identifiers and redact
request/response captures.

## Supported version

Until the first stable release, only the latest commit on `main` receives
security fixes.

## Security expectations

- Never commit `.env` files or production secrets.
- Treat Supabase secret/service-role keys as server-only credentials.
- Keep application authorization and PostgreSQL RLS enabled together.
- Rotate QR security versions after suspected display credential exposure.
- Deploy the web/API endpoint behind HTTPS and configure rate limiting at the edge.
- Run the missing-checkout job with a dedicated secret that differs from the QR signing secret.
