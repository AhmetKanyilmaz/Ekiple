import { assertLocalDemoE2ETarget } from "./e2e-target.mjs";

const baseURL = "http://127.0.0.1:3106";
const command =
  "pnpm --filter @workforce/web exec next dev --hostname 127.0.0.1 --port 3106";

/** Called while loading config, before Playwright starts or probes a server. */
export function createDemoE2EConfig(environment) {
  assertLocalDemoE2ETarget(baseURL, environment);
  return {
    testDir: "./e2e",
    testMatch: "demo-mode.spec.ts",
    fullyParallel: false,
    workers: 1,
    expect: { timeout: 15_000 },
    use: { baseURL, browserName: "chromium", screenshot: "only-on-failure" },
    webServer: {
      command,
      url: `${baseURL}/login`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        ...Object.fromEntries(
          Object.entries(environment).filter(
            ([, value]) => typeof value === "string",
          ),
        ),
        // Explicit process values take precedence over Next's .env files.
        SUPABASE_PUBLIC_URL: environment.SUPABASE_PUBLIC_URL,
        SUPABASE_INTERNAL_URL: environment.SUPABASE_INTERNAL_URL,
        SUPABASE_PUBLISHABLE_KEY: environment.SUPABASE_PUBLISHABLE_KEY,
        SUPABASE_SERVER_URL:
          environment.SUPABASE_SERVER_URL || environment.SUPABASE_INTERNAL_URL,
        APP_URL: baseURL,
        DEMO_MODE: "true",
      },
    },
  };
}

/** Also fail before requests if someone selects the suite with another config. */
export function assertFreshDemoE2EServer(actualBaseURL, server, environment) {
  const expected = createDemoE2EConfig(environment).webServer;
  if (
    actualBaseURL !== baseURL ||
    !server ||
    server.reuseExistingServer !== false ||
    server.command !== expected.command ||
    server.url !== expected.url ||
    [
      "SUPABASE_PUBLIC_URL",
      "SUPABASE_INTERNAL_URL",
      "SUPABASE_PUBLISHABLE_KEY",
      "SUPABASE_SERVER_URL",
      "APP_URL",
      "DEMO_MODE",
    ].some((key) => server.env?.[key] !== expected.env[key])
  ) {
    throw new Error(
      "Demo E2E requires the fresh isolated server from playwright.demo.config.mjs.",
    );
  }
}
