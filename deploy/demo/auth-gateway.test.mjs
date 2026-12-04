import assert from "node:assert/strict";
import { test } from "node:test";

import worker, { handleDemoAuthGateway } from "./auth-gateway.mjs";

const origin = "https://abcdefghijklmnopqrst.supabase.co";
const publicOrigin = "https://demo-api.example.com";
const publishableKey = "sb_publishable_test";

function request(path, method = "GET", options = {}) {
  return new Request(`${publicOrigin}${path}`, { method, ...options });
}

function upstream(
  fetchImpl = async () =>
    new Response("{}", { headers: { "content-type": "application/json" } }),
) {
  return { url: origin, publishableKey, fetch: fetchImpl };
}

for (const [method, path] of [
  ["POST", "/auth/v1/signup"],
  ["PUT", "/auth/v1/user"],
  ["DELETE", "/auth/v1/user"],
  ["PUT", "/auth/v1/user/"],
  ["PUT", "/auth/v1/%75ser"],
  ["POST", "/auth/v1/recover"],
  ["POST", "/auth/v1/otp"],
  ["POST", "/auth/v1/invite"],
  ["POST", "/auth/v1/admin/users"],
  ["POST", "/auth/v1/factors"],
  ["POST", "/auth/v1/token?grant_type=id_token"],
  ["POST", "/rest/v1/rpc/create_owner_organization"],
  ["DELETE", "/rest/v1/organizations?id=eq.demo"],
  ["PATCH", "/rest/v1/organization_memberships?id=eq.owner"],
]) {
  test(`blocks direct ${method} ${path} before upstream access`, async () => {
    let accessed = false;
    const response = await handleDemoAuthGateway(
      request(path, method),
      upstream(async () => {
        accessed = true;
        throw new Error("must not access");
      }),
    );
    assert.equal(response.status, 403);
    assert.equal(accessed, false);
    assert.equal((await response.json()).code, "DEMO_OPERATION_DISABLED");
  });
}

for (const [method, path] of [
  ["POST", "/auth/v1/token?grant_type=password"],
  ["POST", "/auth/v1/token?grant_type=refresh_token"],
  ["POST", "/auth/v1/logout?scope=local"],
  ["GET", "/auth/v1/user"],
  ["GET", "/auth/v1/.well-known/jwks.json"],
  ["GET", "/rest/v1/employees?select=id%2Cfull_name"],
  ["POST", "/rest/v1/rpc/create_employee"],
  ["PATCH", "/rest/v1/manager_branch_assignments?id=eq.123"],
  ["POST", "/storage/v1/object/employee-documents/demo/test.pdf"],
  [
    "GET",
    "/storage/v1/object/sign/employee-documents/demo/test.pdf?token=signed",
  ],
  ["POST", "/functions/v1/example"],
  ["GET", "/realtime/v1/websocket?vsn=1.0.0"],
]) {
  test(`proxies required public traffic: ${method} ${path}`, async () => {
    let received;
    const response = await handleDemoAuthGateway(
      request(path, method),
      upstream(async (req) => {
        received = req;
        return new Response('{"ok":true}', {
          headers: {
            "content-type": "application/json",
            "content-range": "0-1/2",
          },
        });
      }),
    );
    assert.equal(received.url, `${origin}${path}`);
    assert.equal(received.method, method);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true });
    assert.equal(response.headers.get("content-range"), "0-1/2");
  });
}

test("preserves binary bodies and public auth headers, strips admin and hop headers in both directions", async () => {
  const body = new Uint8Array([0, 255, 10, 42]);
  let received;
  const response = await handleDemoAuthGateway(
    request("/storage/v1/object/docs/demo.pdf?upsert=true", "POST", {
      body,
      headers: {
        authorization: "Bearer user-token",
        apikey: "untrusted-key",
        "content-type": "application/pdf",
        "x-upsert": "true",
        connection: "x-private",
        "x-private": "secret",
        "x-supabase-auth-admin": "true",
        "x-forwarded-host": "evil.example",
        "x-http-method-override": "DELETE",
      },
    }),
    upstream(async (req) => {
      received = req;
      return new Response("created", {
        status: 201,
        headers: {
          "content-type": "text/plain",
          "sb-project-ref": "private-project",
          "x-supabase-auth-admin": "secret",
          authorization: "Bearer secret",
          apikey: "secret",
          "set-cookie": "secret=1",
          connection: "etag",
          etag: "hidden",
          "x-upstream": origin,
          location: `${origin}/auth/v1/user`,
        },
      });
    }),
  );
  assert.deepEqual(new Uint8Array(await received.arrayBuffer()), body);
  assert.equal(received.headers.get("authorization"), "Bearer user-token");
  assert.equal(received.headers.get("apikey"), publishableKey);
  assert.equal(received.headers.get("x-upsert"), "true");
  for (const header of [
    "connection",
    "x-private",
    "x-supabase-auth-admin",
    "x-forwarded-host",
    "x-http-method-override",
  ])
    assert.equal(received.headers.get(header), null);
  for (const header of [
    "connection",
    "sb-project-ref",
    "x-supabase-auth-admin",
    "authorization",
    "apikey",
    "set-cookie",
    "etag",
    "x-upstream",
    "location",
  ])
    assert.equal(response.headers.get(header), null);
  assert.equal(await response.text(), "created");
});

test("does not follow upstream redirects or reveal raw upstream errors", async () => {
  for (const status of [302, 400, 401, 429, 500]) {
    const response = await handleDemoAuthGateway(
      request("/auth/v1/user"),
      upstream(async (req) => {
        assert.equal(req.redirect, "manual");
        return new Response(`secret ${origin}`, {
          status,
          headers: { location: `${origin}/secret` },
        });
      }),
    );
    assert.equal(response.status, status === 302 ? 502 : status);
    assert.equal(response.headers.get("location"), null);
    const body = await response.text();
    assert.equal(body.includes("secret"), false);
    assert.equal(body.includes(origin), false);
  }
  const failed = await handleDemoAuthGateway(
    request("/auth/v1/user"),
    upstream(async () => {
      throw new Error(`secret ${origin}`);
    }),
  );
  assert.equal(failed.status, 502);
  assert.equal((await failed.text()).includes("secret"), false);
});

test("cannot act as an open proxy or reach non-public Supabase services", async () => {
  for (const path of [
    "//evil.example/auth/v1/user",
    "/pg/meta",
    "/auth/v1/user%2f..%2fadmin",
    "/rest/v1/%252e%252e/admin",
  ]) {
    const response = await handleDemoAuthGateway(
      request(path),
      upstream(async () => {
        throw new Error("unexpected access");
      }),
    );
    assert.ok([400, 403, 404].includes(response.status));
  }
  for (const url of [
    "http://127.0.0.1",
    "https://evil.example",
    `${origin}/path`,
    `https://user:password@abcdefghijklmnopqrst.supabase.co`,
    `${origin}:8443`,
  ]) {
    const response = await handleDemoAuthGateway(request("/auth/v1/user"), {
      ...upstream(),
      url,
    });
    assert.equal(response.status, 503);
  }
});

test("blocks server credentials and restricts CORS to the configured demo app", async () => {
  const serviceToken = `header.${Buffer.from(JSON.stringify({ role: "service_role" })).toString("base64url")}.signature`;
  for (const token of ["sb_secret_private", serviceToken]) {
    const response = await handleDemoAuthGateway(
      request("/rest/v1/employees", "GET", {
        headers: { authorization: `Bearer ${token}` },
      }),
      upstream(),
    );
    assert.equal(response.status, 403);
  }
  const env = {
    SUPABASE_SERVER_URL: origin,
    SUPABASE_PUBLISHABLE_KEY: publishableKey,
    DEMO_APP_ORIGIN: "https://demo.example.com",
  };
  const preflight = await worker.fetch(
    request("/auth/v1/token?grant_type=password", "OPTIONS", {
      headers: {
        origin: env.DEMO_APP_ORIGIN,
        "access-control-request-method": "POST",
      },
    }),
    env,
  );
  assert.equal(preflight.status, 204);
  assert.equal(
    preflight.headers.get("access-control-allow-origin"),
    env.DEMO_APP_ORIGIN,
  );
  const denied = await worker.fetch(
    request("/auth/v1/user", "GET", {
      headers: { origin: "https://evil.example" },
    }),
    env,
  );
  assert.equal(denied.status, 403);
  assert.equal(denied.headers.get("access-control-allow-origin"), null);
});

test("preserves only known business error identifiers, without database details", async () => {
  for (const [code, upstreamMessage, expectedMessage] of [
    ["P0001", "PERIOD_CLOSED for private tenant 123", "PERIOD_CLOSED"],
    [
      "P0001",
      "TIMESHEET_BLOCKED private database details",
      "TIMESHEET_BLOCKED",
    ],
    [
      "23514",
      "shift with attendance cannot be cancelled",
      "shift with attendance cannot be cancelled",
    ],
    ["P0003", "private rate limit key", "Demo request could not be completed."],
    ["22023", "private input", "Demo request could not be completed."],
  ]) {
    const response = await handleDemoAuthGateway(
      request("/rest/v1/rpc/create_shift", "POST"),
      upstream(async () =>
        Response.json(
          { code, message: upstreamMessage, details: "private", hint: origin },
          { status: 400 },
        ),
      ),
    );
    assert.deepEqual(await response.json(), { code, message: expectedMessage });
  }
});

test("rejects repeated path separators before routing", async () => {
  const response = await handleDemoAuthGateway(
    request("/rest/v1//rpc/create_owner_organization", "POST"),
    upstream(),
  );
  assert.equal(response.status, 400);
});
