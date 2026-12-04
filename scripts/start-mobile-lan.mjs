import { spawnSync } from "node:child_process";

const hostIndex = process.argv.indexOf("--host");
const host = hostIndex >= 0 ? process.argv[hostIndex + 1] : undefined;

if (!host) {
  process.stderr.write(
    "Usage: node scripts/start-mobile-lan.mjs --host <LAN-IP>\n",
  );
  process.exit(1);
}

process.stdout.write(
  `Configure the web installation with a LAN-accessible manifest, then connect the app to http://${host}:3000 using its connection screen.\n`,
);

const expo = spawnSync(
  "pnpm",
  ["--filter", "@workforce/mobile", "exec", "expo", "start", "--lan"],
  {
    shell: process.platform === "win32",
    stdio: "inherit",
  },
);

process.exit(expo.status ?? 1);
