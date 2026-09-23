import { existsSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

if (!process.env.TUNNEL_TOKEN && !process.env.TUNNEL_TOKEN_FILE) {
  process.stderr.write(
    "Set TUNNEL_TOKEN or TUNNEL_TOKEN_FILE from a remotely managed Cloudflare Tunnel.\n",
  );
  process.exit(1);
}

const portableWindowsBinary = process.env.LOCALAPPDATA
  ? join(process.env.LOCALAPPDATA, "Programs", "cloudflared", "cloudflared.exe")
  : null;
const command =
  portableWindowsBinary && existsSync(portableWindowsBinary)
    ? portableWindowsBinary
    : process.platform === "win32"
      ? "cloudflared.exe"
      : "cloudflared";

const result = spawnSync(command, ["tunnel", "--no-autoupdate", "run"], {
  env: process.env,
  stdio: "inherit",
});

if (result.error) {
  process.stderr.write(
    `cloudflared could not be started: ${result.error.message}\n`,
  );
}

process.exit(result.status ?? 1);
