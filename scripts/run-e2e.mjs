import { spawnSync } from "node:child_process";

const environment = { ...process.env };

if (
  !environment.NEXT_PUBLIC_SUPABASE_URL ||
  !environment.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  !environment.SUPABASE_SECRET_KEY
) {
  const status = spawnSync(
    "pnpm",
    ["exec", "supabase", "status", "-o", "env"],
    {
      encoding: "utf8",
      shell: process.platform === "win32",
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

  environment.NEXT_PUBLIC_SUPABASE_URL ??= local.API_URL;
  environment.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??= local.PUBLISHABLE_KEY;
  environment.SUPABASE_SECRET_KEY ??= local.SECRET_KEY;
}

environment.APP_URL ??= "http://127.0.0.1:3000";
environment.QR_SIGNING_SECRET ??=
  "local-e2e-qr-signing-secret-at-least-32-chars";
environment.INTERNAL_JOB_SECRET ??=
  "local-e2e-job-secret-at-least-32-characters";

const result = spawnSync(
  "pnpm",
  ["exec", "playwright", "test", ...process.argv.slice(2)],
  {
    env: environment,
    shell: process.platform === "win32",
    stdio: "inherit",
  },
);

process.exit(result.status ?? 1);
