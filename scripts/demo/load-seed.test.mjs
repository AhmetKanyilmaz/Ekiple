import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { PassThrough, Writable } from "node:stream";
import test from "node:test";

import { loadDemoSeed } from "./load-seed.mjs";

const databaseUrl = "postgresql://postgres:secret@127.0.0.1:5432/postgres";
const resetAt = "2026-12-03T20:59:00Z";

function processBoundary({ code = 0, stderr = "" } = {}) {
  const calls = [];
  const spawnImpl = (command, args, options) => {
    const child = new EventEmitter();
    const call = { command, args, options, sql: "" };
    calls.push(call);
    child.stderr = new PassThrough();
    child.stdout = new PassThrough();
    child.stdin = new Writable({
      write(chunk, _encoding, next) {
        call.sql += chunk.toString();
        next();
      },
      final(next) {
        next();
        queueMicrotask(() => {
          child.stderr.end(stderr);
          child.emit("close", code);
        });
      },
    });
    return child;
  };
  return { calls, spawnImpl };
}

test("rejects missing, malformed, and non-PostgreSQL URLs before starting psql", async () => {
  for (const value of [undefined, "not a url", "https://example.invalid/db"]) {
    await assert.rejects(
      loadDemoSeed({
        databaseUrl: value,
        resetAt,
        spawnImpl: () => assert.fail("must not spawn"),
      }),
      /DEMO_DATABASE_URL.*PostgreSQL/,
    );
  }
});

test("rejects invalid or ambiguous reset timestamps before starting psql", async () => {
  for (const value of [
    undefined,
    "today",
    "2026-12-03",
    "2026-02-30T00:00:00Z",
    "2026-12-03T24:00:00Z",
    "2026-12-03T20:59:00Z'; DROP TABLE auth.users;",
  ]) {
    await assert.rejects(
      loadDemoSeed({
        databaseUrl,
        resetAt: value,
        spawnImpl: () => assert.fail("must not spawn"),
      }),
      /DEMO_RESET_AT.*ISO/,
    );
  }
});

test("normalizes an explicitly zoned ISO timestamp to the same UTC instant", async () => {
  const { calls, spawnImpl } = processBoundary();
  await loadDemoSeed({
    databaseUrl,
    resetAt: "2026-12-03T23:59:00+03:00",
    spawnImpl,
  });
  assert.match(
    calls[0].sql,
    /set_config\('app\.demo_reset_at', '2026-12-03T20:59:00\.000Z', true\)/,
  );
});

test("runs the SQL with fail-fast and atomic transaction flags and a local reset timestamp", async () => {
  const { calls, spawnImpl } = processBoundary();
  await loadDemoSeed({ databaseUrl, resetAt, spawnImpl });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].command, "psql");
  assert.ok(calls[0].args.includes("ON_ERROR_STOP=1"));
  assert.ok(calls[0].args.includes("--single-transaction"));
  assert.ok(calls[0].args.includes("--no-psqlrc"));
  assert.ok(calls[0].args.includes("--file=-"));
  assert.ok(calls[0].args.includes(`--dbname=${databaseUrl}`));
  assert.equal(calls[0].options.shell, false);
  assert.match(
    calls[0].sql,
    /set_config\('app\.demo_reset_at', '2026-12-03T20:59:00\.000Z', true\)/,
  );
});

test("allows repeated calls at the same reset timestamp", async () => {
  const { calls, spawnImpl } = processBoundary();
  await loadDemoSeed({ databaseUrl, resetAt, spawnImpl });
  await loadDemoSeed({ databaseUrl, resetAt, spawnImpl });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].sql, calls[1].sql);
  // Actual database duplicate-key safety is covered by demo_seed_test.sql and the two-load acceptance run.
});

test("surfaces SQL failure without exposing database credentials", async () => {
  const { spawnImpl } = processBoundary({
    code: 3,
    stderr: `ERROR: demo reset timestamp differs; full schema reset required (${databaseUrl}, password secret)`,
  });
  await assert.rejects(
    loadDemoSeed({ databaseUrl, resetAt, spawnImpl }),
    (error) =>
      /full schema reset required/.test(error.message) &&
      !error.message.includes("secret"),
  );
});

test("reports a missing psql executable", async () => {
  const spawnImpl = () => {
    const child = new EventEmitter();
    child.stdin = new PassThrough();
    child.stderr = new PassThrough();
    child.stdout = new PassThrough();
    queueMicrotask(() =>
      child.emit(
        "error",
        Object.assign(new Error("spawn psql ENOENT"), { code: "ENOENT" }),
      ),
    );
    return child;
  };
  await assert.rejects(
    loadDemoSeed({ databaseUrl, resetAt, spawnImpl }),
    /psql.*ENOENT/,
  );
});

test("uses only the explicitly named container in optional local Docker mode", async () => {
  const prior = process.env.DEMO_PSQL_CONTAINER;
  try {
    process.env.DEMO_PSQL_CONTAINER = "supabase_db_calisan-yonetim2";
    const { calls, spawnImpl } = processBoundary();
    await loadDemoSeed({ databaseUrl, resetAt, spawnImpl });
    assert.equal(calls[0].command, "docker");
    assert.deepEqual(calls[0].args.slice(0, 4), [
      "exec",
      "-i",
      "supabase_db_calisan-yonetim2",
      "psql",
    ]);
    assert.ok(calls[0].args.includes(`--dbname=${databaseUrl}`));
    process.env.DEMO_PSQL_CONTAINER = "--privileged bad";
    await assert.rejects(
      loadDemoSeed({ databaseUrl, resetAt, spawnImpl }),
      /DEMO_PSQL_CONTAINER/,
    );
  } finally {
    if (prior === undefined) delete process.env.DEMO_PSQL_CONTAINER;
    else process.env.DEMO_PSQL_CONTAINER = prior;
  }
});
