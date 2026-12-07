import { pathToFileURL } from "node:url";

export const DEFAULT_JOB_PATHS = [
  "/api/internal/jobs/missing-checkouts",
  "/api/internal/jobs/shift-monitor",
  "/api/internal/jobs/document-expiry",
  "/api/internal/jobs/push-delivery",
];

export function parseMaintenanceTimeout(value) {
  if (value === undefined) return 10_000;
  if (!/^\d+$/.test(value)) throw new Error("Invalid maintenance timeout.");
  const timeout = Number(value);
  if (!Number.isSafeInteger(timeout) || timeout < 1 || timeout > 120_000) {
    throw new Error("Invalid maintenance timeout.");
  }
  return timeout;
}

export async function runMaintenanceJobs({
  baseUrl,
  secret,
  fetchImpl = fetch,
  jobPaths = DEFAULT_JOB_PATHS,
  timeoutMs = 10_000,
}) {
  if (!baseUrl || !secret) {
    throw new Error(
      "INTERNAL_JOB_BASE_URL and INTERNAL_JOB_SECRET must be configured.",
    );
  }

  const origin = new URL(baseUrl);
  if (!["http:", "https:"].includes(origin.protocol)) {
    throw new Error("INTERNAL_JOB_BASE_URL must use HTTP or HTTPS.");
  }

  const results = [];
  for (const path of jobPaths) {
    const response = await fetchImpl(new URL(path, origin).toString(), {
      method: "POST",
      headers: { authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      throw new Error(
        `Maintenance job ${path} failed with ${response.status}.`,
      );
    }
    results.push({ path, status: response.status });
  }
  return results;
}

async function main() {
  const results = await runMaintenanceJobs({
    baseUrl: process.env.INTERNAL_JOB_BASE_URL,
    secret: process.env.INTERNAL_JOB_SECRET,
    timeoutMs: parseMaintenanceTimeout(process.env.INTERNAL_JOB_TIMEOUT_MS),
  });
  process.stdout.write(`${JSON.stringify({ jobs: results })}\n`);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch((error) => {
    process.stderr.write(
      `${error instanceof Error ? error.message : "Maintenance jobs failed."}\n`,
    );
    process.exitCode = 1;
  });
}
