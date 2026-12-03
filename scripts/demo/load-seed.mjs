import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

/** Load optional demo fixtures into a fully migrated database, atomically. */
export async function loadDemoSeed({
  databaseUrl,
  resetAt,
  spawnImpl = spawn,
}) {
  let database;
  try {
    database = new URL(databaseUrl);
  } catch {
    throw new Error("DEMO_DATABASE_URL must be a PostgreSQL URL.");
  }
  if (
    !["postgres:", "postgresql:"].includes(database.protocol) ||
    !database.hostname
  ) {
    throw new Error("DEMO_DATABASE_URL must be a PostgreSQL URL.");
  }

  const timestamp =
    typeof resetAt === "string" &&
    /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/.exec(
      resetAt,
    );
  const parsed = new Date(resetAt);
  if (
    !timestamp ||
    !Number.isFinite(parsed.getTime()) ||
    new Date(`${timestamp[1]}Z`).toISOString().slice(0, 19) !== timestamp[1]
  ) {
    throw new Error(
      "DEMO_RESET_AT must be a valid ISO timestamp with an explicit timezone.",
    );
  }
  const container = process.env.DEMO_PSQL_CONTAINER;
  if (
    container !== undefined &&
    !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(container)
  ) {
    throw new Error(
      "DEMO_PSQL_CONTAINER must be an explicit valid container name.",
    );
  }

  const [seed, verify] = await Promise.all([
    readFile(new URL("../../supabase/demo/seed.sql", import.meta.url), "utf8"),
    readFile(
      new URL("../../supabase/demo/verify.sql", import.meta.url),
      "utf8",
    ),
  ]);
  const sql = `select set_config('app.demo_reset_at', '${parsed.toISOString()}', true);\n${seed}\n${verify}\n`;
  const args = [
    `--dbname=${databaseUrl}`,
    "--no-psqlrc",
    "--no-password",
    "--set",
    "ON_ERROR_STOP=1",
    "--single-transaction",
    "--file=-",
  ];
  const command = container ? "docker" : "psql";
  if (container) args.unshift("exec", "-i", container, "psql");

  await new Promise((resolve, reject) => {
    const child = spawnImpl(command, args, {
      shell: false,
      env: process.env,
      stdio: ["pipe", "ignore", "pipe"],
    });
    let errorOutput = "";
    child.stderr.on("data", (chunk) => {
      errorOutput = (errorOutput + chunk.toString()).slice(-16_384);
    });
    child.once("error", reject);
    child.stdin.on("error", reject);
    child.once("close", (code) => {
      if (code === 0) resolve();
      else {
        const safeOutput = errorOutput
          .replaceAll(databaseUrl, "[database URL]")
          .replaceAll(
            decodeURIComponent(database.password) || "\0",
            "[redacted]",
          );
        reject(
          new Error(`Demo seed failed (exit ${code}): ${safeOutput.trim()}`),
        );
      }
    });
    child.stdin.end(sql);
  });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  loadDemoSeed({
    databaseUrl: process.env.DEMO_DATABASE_URL,
    resetAt: process.env.DEMO_RESET_AT ?? new Date().toISOString(),
  })
    .then(() => {
      process.stdout.write("Demo fixtures loaded and verified.\n");
    })
    .catch((error) => {
      process.stderr.write(
        `${error instanceof Error ? error.message : "Demo seed failed."}\n`,
      );
      process.exitCode = 1;
    });
}
