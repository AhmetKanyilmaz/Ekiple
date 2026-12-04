import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const environment = { ...process.env };
const require = createRequire(import.meta.url);

if (
  !environment.SUPABASE_INTERNAL_URL ||
  !environment.SUPABASE_PUBLIC_URL ||
  !environment.SUPABASE_PUBLISHABLE_KEY ||
  !environment.SUPABASE_SECRET_KEY
) {
  const status = spawnSync(
    process.execPath,
    [require.resolve("supabase/dist/supabase.js"), "status", "-o", "env"],
    {
      encoding: "utf8",
    },
  );

  if (status.status !== 0) {
    process.stderr.write(
      status.stderr || status.stdout || "Supabase status failed.\n",
    );
    process.exit(status.status ?? 1);
  }

  const local = Object.fromEntries(
    status.stdout
      .split(/\r?\n/)
      .map((line) => line.match(/^([A-Z_]+)="(.*)"$/))
      .filter(Boolean)
      .map((match) => [match[1], match[2]]),
  );

  environment.SUPABASE_INTERNAL_URL ??= local.API_URL;
  environment.SUPABASE_PUBLIC_URL ??= local.API_URL;
  environment.SUPABASE_PUBLISHABLE_KEY ??= local.PUBLISHABLE_KEY;
  environment.SUPABASE_SECRET_KEY ??= local.SECRET_KEY;
}

environment.APP_URL ??= "http://127.0.0.1:3000";
environment.QR_SIGNING_SECRET ??=
  "local-e2e-qr-signing-secret-at-least-32-chars";
environment.INTERNAL_JOB_SECRET ??=
  "local-e2e-job-secret-at-least-32-characters";

const result = spawnSync(
  process.execPath,
  [require.resolve("@playwright/test/cli"), "test", ...process.argv.slice(2)],
  {
    env: environment,
    stdio: "inherit",
  },
);

process.exit(result.status ?? 1);
