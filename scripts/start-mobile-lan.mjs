import { spawnSync } from "node:child_process";

const hostIndex = process.argv.indexOf("--host");
const host = hostIndex >= 0 ? process.argv[hostIndex + 1] : undefined;

if (!host) {
  process.stderr.write(
    "Usage: node scripts/start-mobile-lan.mjs --host <LAN-IP>\n",
  );
  process.exit(1);
}

const status = spawnSync("pnpm", ["exec", "supabase", "status", "-o", "env"], {
  encoding: "utf8",
  shell: process.platform === "win32",
});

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
const publicKey = local.PUBLISHABLE_KEY ?? local.ANON_KEY;

if (!publicKey) {
  process.stderr.write("Supabase public key could not be resolved.\n");
  process.exit(1);
}

const environment = {
  ...process.env,
  EXPO_PUBLIC_SUPABASE_URL: `http://${host}:55321`,
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publicKey,
  EXPO_PUBLIC_API_URL: `http://${host}:3000`,
};

const expo = spawnSync(
  "pnpm",
  ["--filter", "@workforce/mobile", "exec", "expo", "start", "--lan"],
  {
    env: environment,
    shell: process.platform === "win32",
    stdio: "inherit",
  },
);

process.exit(expo.status ?? 1);
