import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createDemoE2EConfig,
  assertFreshDemoE2EServer,
} from "./e2e-server.mjs";

const local = {
  DEMO_E2E: "true",
  DEMO_E2E_DISPOSABLE: "true",
  SUPABASE_PUBLIC_URL: "http://127.0.0.1:55321",
  SUPABASE_INTERNAL_URL: "http://127.0.0.1:55321",
  SUPABASE_PUBLISHABLE_KEY: "local-test-key",
};

test("fresh demo server cannot reuse a localhost app with a different backend", () => {
  const config = createDemoE2EConfig(local);
  assert.equal(config.use.baseURL, "http://127.0.0.1:3106");
  assert.equal(config.webServer.reuseExistingServer, false);
  assert.equal(config.webServer.url, "http://127.0.0.1:3106/login");
  assert.match(
    config.webServer.command,
    /next dev --hostname 127\.0\.0\.1 --port 3106$/,
  );
  assert.equal(
    config.webServer.env.SUPABASE_PUBLIC_URL,
    "http://127.0.0.1:55321",
  );
  assert.equal(
    config.webServer.env.SUPABASE_SERVER_URL,
    "http://127.0.0.1:55321",
  );
  assert.equal(config.webServer.env.DEMO_MODE, "true");
  assert.doesNotThrow(() =>
    assertFreshDemoE2EServer(config.use.baseURL, config.webServer, local),
  );
  assert.throws(
    () =>
      assertFreshDemoE2EServer(
        config.use.baseURL,
        { ...config.webServer, reuseExistingServer: true },
        local,
      ),
    /fresh/,
  );
});

test("refuses hosted backend before producing any server launch configuration", () => {
  assert.throws(
    () =>
      createDemoE2EConfig({
        ...local,
        SUPABASE_PUBLIC_URL: "https://hosted.supabase.co",
      }),
    /local/i,
  );
  assert.throws(
    () =>
      createDemoE2EConfig({
        ...local,
        SUPABASE_SERVER_URL: "https://hosted.supabase.co",
      }),
    /local/i,
  );
});

test("rejects overridden or missing server binding before test requests", () => {
  const config = createDemoE2EConfig(local);
  assert.throws(
    () => assertFreshDemoE2EServer(config.use.baseURL, null, local),
    /fresh/,
  );
  assert.throws(
    () =>
      assertFreshDemoE2EServer(
        "http://localhost:3000",
        config.webServer,
        local,
      ),
    /fresh/,
  );
  assert.throws(
    () =>
      assertFreshDemoE2EServer(
        config.use.baseURL,
        {
          ...config.webServer,
          env: {
            ...config.webServer.env,
            SUPABASE_PUBLIC_URL: "https://hosted.supabase.co",
          },
        },
        local,
      ),
    /fresh/,
  );
});
