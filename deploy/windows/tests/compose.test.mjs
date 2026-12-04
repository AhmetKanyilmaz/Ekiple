import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import test from "node:test";

const root = new URL("../", import.meta.url);
const fake = {
  EKIPLE_DATA_DIR: "/tmp/ekiple-validation-data",
  EKIPLE_BIND_IP: "127.0.0.1",
  EKIPLE_IMAGE: `example/ekiple@sha256:${"a".repeat(64)}`,
  POSTGRES_PASSWORD: "disposable-test-password",
  JWT_SECRET: "disposable-test-secret-at-least-32-characters",
  ANON_KEY: "disposable-anonymous-key",
  SERVICE_ROLE_KEY: "disposable-service-key",
  SUPABASE_PUBLISHABLE_KEY: "disposable-publishable-key",
  SUPABASE_SECRET_KEY: "disposable-server-key",
  QR_SIGNING_SECRET: "disposable-qr-secret-at-least-32-characters",
  INTERNAL_JOB_SECRET: "disposable-job-secret-at-least-32-characters",
  APP_URL: "http://192.168.1.10:3000",
  SUPABASE_PUBLIC_URL: "http://192.168.1.10:8000",
  INSTALLATION_ID: "10000000-0000-4000-8000-000000000001",
  INSTALLATION_NAME: "Disposable test",
  APP_VERSION: "1.0.0",
  SECRET_KEY_BASE:
    "disposable-secret-base-at-least-64-characters-000000000000000000",
  REALTIME_DB_ENC_KEY: "disposable-key16",
  TUNNEL_TOKEN_FILE: "/tmp/ekiple-validation-tunnel-token",
};

function render(publicMode = false) {
  const files = publicMode
    ? ["-f", "compose.yaml", "-f", "compose.public.yaml", "--profile", "public"]
    : ["-f", "compose.yaml"];
  const result = spawnSync(
    "docker",
    ["compose", ...files, "config", "--format", "json"],
    {
      cwd: root,
      env: { ...process.env, ...fake },
      encoding: "utf8",
    },
  );
  assert.equal(
    result.status,
    0,
    result.stderr || "Docker Compose config failed",
  );
  return JSON.parse(result.stdout);
}

test("compose pins third-party images and keeps database and administration private", async () => {
  const config = render();
  const manifest = JSON.parse(
    await readFile(new URL("versions.json", root), "utf8"),
  );
  for (const [service, image] of Object.entries({
    "api-gw": "gateway",
    auth: "auth",
    rest: "rest",
    realtime: "realtime",
    storage: "storage",
    imgproxy: "imgproxy",
    db: "database",
  })) {
    assert.equal(
      config.services[service].image,
      manifest.images[image],
      service,
    );
  }
  for (const [name, service] of Object.entries(config.services)) {
    assert.match(service.image, /@sha256:[a-f0-9]{64}$/, name);
    if (!["web", "api-gw"].includes(name)) {
      assert.equal(service.ports?.length ?? 0, 0, `${name} publishes a port`);
    }
  }
  assert.ok(config.services.db.healthcheck);
  assert.equal(
    config.services.db.depends_on["db-config-init"].condition,
    "service_completed_successfully",
  );
  assert.ok(config.services.auth.healthcheck);
  assert.ok(config.services.rest.healthcheck);
  assert.ok(config.services.storage.healthcheck);
  assert.ok(config.services.realtime.healthcheck);
  assert.ok(config.services.web.healthcheck);
  assert.ok(config.services.worker.healthcheck);
});

test("public tunnel uses a protected token file and does not publish ports", () => {
  const config = render(true);
  assert.match(config.services.tunnel.image, /@sha256:[a-f0-9]{64}$/);
  assert.equal(config.services.tunnel.ports?.length ?? 0, 0);
  assert.equal(config.services.web.ports?.length ?? 0, 0);
  assert.equal(config.services["api-gw"].ports?.length ?? 0, 0);
  assert.match(JSON.stringify(config.services.tunnel), /tunnel_token/);
});

test("compose references the installation directory and excludes demo fixtures", async () => {
  const source = await readFile(new URL("compose.yaml", root), "utf8");
  assert.match(source, /EKIPLE_DATA_DIR/);
  assert.doesNotMatch(source, /supabase\/demo|demo\/seed|docker\.sock/i);
  assert.match(source, /EKIPLE_IMAGE/);
});
