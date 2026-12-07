import assert from "node:assert/strict";
import test from "node:test";

import {
  DEFAULT_JOB_PATHS,
  parseMaintenanceTimeout,
  runMaintenanceJobs,
} from "./run-maintenance-jobs.mjs";

test("accepts a bounded timeout for a sleeping demo server", () => {
  assert.equal(parseMaintenanceTimeout(undefined), 10_000);
  assert.equal(parseMaintenanceTimeout("90000"), 90_000);
  for (const value of ["0", "120001", "2.5", "invalid", "-1"]) {
    assert.throws(() => parseMaintenanceTimeout(value), /timeout/i);
  }
});

test("runs every implemented maintenance endpoint", () => {
  assert.deepEqual(DEFAULT_JOB_PATHS, [
    "/api/internal/jobs/missing-checkouts",
    "/api/internal/jobs/shift-monitor",
    "/api/internal/jobs/document-expiry",
    "/api/internal/jobs/push-delivery",
  ]);
});

test("calls configured jobs sequentially with the bearer secret", async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, authorization: init.headers.authorization });
    return new Response(JSON.stringify({ data: {} }), { status: 200 });
  };

  const result = await runMaintenanceJobs({
    baseUrl: "https://panel.example.com/",
    secret: "job-secret",
    fetchImpl,
    jobPaths: ["/first", "/second"],
    timeoutMs: 100,
  });

  assert.deepEqual(calls, [
    {
      url: "https://panel.example.com/first",
      authorization: "Bearer job-secret",
    },
    {
      url: "https://panel.example.com/second",
      authorization: "Bearer job-secret",
    },
  ]);
  assert.deepEqual(result, [
    { path: "/first", status: 200 },
    { path: "/second", status: 200 },
  ]);
});

test("stops after the first failed job", async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    return new Response("failed", { status: 503 });
  };

  await assert.rejects(
    runMaintenanceJobs({
      baseUrl: "https://panel.example.com",
      secret: "job-secret",
      fetchImpl,
      jobPaths: ["/first", "/second"],
      timeoutMs: 100,
    }),
    /first.*503/,
  );
  assert.equal(calls, 1);
});

test("rejects missing configuration before making a request", async () => {
  await assert.rejects(
    runMaintenanceJobs({
      baseUrl: "",
      secret: "",
      fetchImpl: async () => new Response(null, { status: 200 }),
      jobPaths: ["/first"],
      timeoutMs: 100,
    }),
    /INTERNAL_JOB_BASE_URL.*INTERNAL_JOB_SECRET/,
  );
});
