import { spawn } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

import { assertDemoResetConfig, readDemoResetConfig } from "./config.mjs";
import { loadDemoSeed } from "./load-seed.mjs";
import { reconcileDemoAuth } from "./reconcile-auth.mjs";
import {
  reconcileDemoStorage,
  verifyDemoStorage,
} from "./reconcile-storage.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const require = createRequire(import.meta.url);

/** Inventory migrations in Node: never hand an unexpanded shell glob to a CLI. */
export async function discoverMigrationPaths(readdirImpl = readdir) {
  try {
    const entries = await readdirImpl(
      new URL("../../supabase/migrations/", import.meta.url),
      { withFileTypes: true },
    );
    const sql = entries.filter((entry) => entry.name.endsWith(".sql"));
    const versions = new Set();
    if (sql.length === 0) throw new Error();
    for (const entry of sql) {
      const match = /^(\d{14})_[a-zA-Z0-9_]+\.sql$/.exec(entry.name);
      if (!entry.isFile() || !match || versions.has(match[1]))
        throw new Error();
      versions.add(match[1]);
    }
    return sql.map((entry) => `supabase/migrations/${entry.name}`).sort();
  } catch {
    throw new Error("Demo migration inventory is missing or invalid.");
  }
}

async function runProcess(
  command,
  args,
  { spawnImpl = spawn, input = "", label },
) {
  try {
    await new Promise((resolve, reject) => {
      const env = { ...process.env };
      // Always use the installed pinned executable, not an environment override.
      delete env.SUPABASE_CLI_BINARY_OVERRIDE;
      const child = spawnImpl(command, args, {
        cwd: root,
        shell: false,
        env,
        stdio: ["pipe", "ignore", "ignore"],
      });
      child.once("error", reject);
      child.stdin.on("error", reject);
      child.once("close", (code) =>
        code === 0 ? resolve() : reject(new Error()),
      );
      child.stdin.end(input);
    });
  } catch {
    // Suppress all subprocess output/causes: even spawn errors include argv.
    throw new Error(`Demo ${label} failed.`);
  }
}

export async function resetDemoSchema(config, { spawnImpl, readdirImpl } = {}) {
  assertDemoResetConfig(config);
  await discoverMigrationPaths(readdirImpl);
  // CLI 2.117 applies migrations automatically. --sql-paths would re-run them
  // as seeds; --remote no longer exists. The guarded URL avoids linked state.
  await runProcess(
    process.execPath,
    [
      require.resolve("supabase/dist/supabase.js"),
      "db",
      "reset",
      "--db-url",
      config.databaseUrl,
      "--yes",
      "--no-seed",
    ],
    { spawnImpl, label: "schema reset" },
  );
}

export async function verifyDemo(config, { spawnImpl, client } = {}) {
  assertDemoResetConfig(config);
  try {
    const verify = await readFile(
      new URL("../../supabase/demo/verify.sql", import.meta.url),
      "utf8",
    );
    await runProcess(
      "psql",
      [
        `--dbname=${config.databaseUrl}`,
        "--no-psqlrc",
        "--no-password",
        "--set",
        "ON_ERROR_STOP=1",
        "--single-transaction",
        "--file=-",
      ],
      {
        spawnImpl,
        input: `SET TRANSACTION READ ONLY;\n${verify}`,
        label: "verification",
      },
    );
    await verifyDemoStorage(config, client);
  } catch {
    throw new Error("Demo verification failed.");
  }
}

/** A failed phase stops the job. Retry the entire reset to recover safely. */
export async function resetDemo(config, deps = {}) {
  assertDemoResetConfig(config);
  let phase = "clock";
  try {
    const resetAt = (deps.now?.() ?? new Date()).toISOString();
    phase = "schema reset";
    await (deps.resetSchema ?? resetDemoSchema)(config, {
      spawnImpl: deps.spawnImpl,
    });
    phase = "Auth reconciliation";
    await (deps.reconcileAuth ?? reconcileDemoAuth)(config, deps.client);
    phase = "tenant seed";
    await (deps.loadSeed ?? loadDemoSeed)({
      databaseUrl: config.databaseUrl,
      resetAt,
      spawnImpl: deps.spawnImpl,
    });
    phase = "Storage reconciliation";
    await (deps.reconcileStorage ?? reconcileDemoStorage)(config, deps.client);
    phase = "verification";
    await (deps.verify ?? verifyDemo)(config, {
      spawnImpl: deps.spawnImpl,
      client: deps.client,
    });
  } catch {
    throw new Error(`Demo reset failed during ${phase}.`);
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    const args = process.argv.slice(2);
    if (args.length > 1 || (args.length === 1 && args[0] !== "--verify"))
      throw new Error();
    const config = readDemoResetConfig(process.env);
    if (args[0] === "--verify") await verifyDemo(config);
    else await resetDemo(config);
    process.stdout.write(
      args[0] === "--verify"
        ? "Demo verified.\n"
        : "Demo reset and verified.\n",
    );
  } catch (error) {
    const phaseFailure =
      /^Demo reset failed during (clock|schema reset|Auth reconciliation|tenant seed|Storage reconciliation|verification)\.$/;
    const message = phaseFailure.test(error?.message)
      ? error.message
      : "Demo operation failed. Check the required configuration and retry.";
    process.stderr.write(
      `${message} Credentials and subprocess output are withheld.\n`,
    );
    process.exitCode = 1;
  }
}
