import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { readDemoResetConfig } from "./config.mjs";
import {
  discoverMigrationPaths,
  resetDemo,
  resetDemoSchema,
  verifyDemo,
} from "./reset.mjs";
import { demoEnvironment, processBoundary } from "./test-support.mjs";

const config = readDemoResetConfig(demoEnvironment());

function phases(failure) {
  const calls = [];
  const phase =
    (name) =>
    async (...args) => {
      calls.push({ name, args });
      if (name === failure)
        throw new Error(
          config.ownerPassword + config.databaseUrl + config.serviceRoleKey,
        );
    };
  return {
    calls,
    deps: {
      now: () => new Date("2026-12-04T12:00:00Z"),
      resetSchema: phase("schema"),
      reconcileAuth: phase("auth"),
      loadSeed: phase("seed"),
      reconcileStorage: phase("storage"),
      verify: phase("verify"),
    },
  };
}

test("guards before all phases and runs schema, Auth, transactional seed, Storage, then verify", async () => {
  const fake = phases();
  await assert.rejects(resetDemo({ ...config }, fake.deps), /validated/);
  assert.equal(fake.calls.length, 0);
  await resetDemo(config, fake.deps);
  assert.deepEqual(
    fake.calls.map(({ name }) => name),
    ["schema", "auth", "seed", "storage", "verify"],
  );
  const seed = fake.calls[2].args[0];
  assert.equal(seed.databaseUrl, config.databaseUrl);
  assert.equal(seed.resetAt, "2026-12-04T12:00:00.000Z");
});

test("every failed phase stops later work, redacts secrets, and permits a complete rerun", async () => {
  const order = ["schema", "auth", "seed", "storage", "verify"];
  for (const [index, phase] of order.entries()) {
    const fake = phases(phase);
    await assert.rejects(resetDemo(config, fake.deps), (error) => {
      for (const secret of [
        config.ownerPassword,
        config.databaseUrl,
        config.serviceRoleKey,
      ])
        assert.equal(error.message.includes(secret), false);
      assert.equal(error.cause, undefined);
      return /failed/.test(error.message);
    });
    assert.deepEqual(
      fake.calls.map(({ name }) => name),
      order.slice(0, index + 1),
    );
    const rerun = phases();
    await resetDemo(config, rerun.deps);
    assert.deepEqual(
      rerun.calls.map(({ name }) => name),
      order,
    );
  }
});

test("discovers real migration paths in deterministic order with no shell glob", async () => {
  const paths = await discoverMigrationPaths();
  assert.ok(paths.length > 10);
  assert.equal(paths[0], "supabase/migrations/20260921173044_tenant_core.sql");
  assert.deepEqual(paths, [...paths].sort());
  assert.ok(paths.every((path) => !path.includes("*")));
  const file = (name, regular = true) => ({ name, isFile: () => regular });
  const readDir = async () => [
    file("20260102000000_second.sql"),
    file("20260101000000_first.sql"),
  ];
  assert.deepEqual(await discoverMigrationPaths(readDir), [
    "supabase/migrations/20260101000000_first.sql",
    "supabase/migrations/20260102000000_second.sql",
  ]);
  for (const entries of [
    [],
    [file("bad.sql")],
    [file("20260101000000_link.sql", false)],
    [file("20260101000000_a.sql"), file("20260101000000_b.sql")],
  ]) {
    await assert.rejects(
      discoverMigrationPaths(async () => entries),
      /migration/i,
    );
  }
});

test("invokes the pinned Supabase Node launcher without a shell, linked state, or default seed", async () => {
  const fake = processBoundary();
  await resetDemoSchema(config, { spawnImpl: fake.spawnImpl });
  assert.equal(fake.calls.length, 1);
  const call = fake.calls[0];
  assert.equal(call.command, process.execPath);
  assert.match(
    call.args[0].replaceAll("\\", "/"),
    /supabase\/dist\/supabase.js$/,
  );
  assert.deepEqual(call.args.slice(1), [
    "db",
    "reset",
    "--db-url",
    config.databaseUrl,
    "--yes",
    "--no-seed",
  ]);
  assert.equal(call.options.shell, false);
  assert.equal(
    resolve(call.options.cwd),
    resolve(fileURLToPath(new URL("../../", import.meta.url))),
  );
  assert.deepEqual(call.options.stdio, ["pipe", "ignore", "ignore"]);
});

test("an invalid migration inventory prevents the reset process", async () => {
  const fake = processBoundary();
  await assert.rejects(
    resetDemoSchema(config, {
      spawnImpl: fake.spawnImpl,
      readdirImpl: async () => [],
    }),
    /migration/i,
  );
  assert.equal(fake.calls.length, 0);
});

test("process exits, thrown spawn errors, and emitted errors never disclose credentials", async () => {
  const sensitive =
    config.databaseUrl + config.ownerPassword + config.serviceRoleKey;
  for (const spawnImpl of [
    processBoundary({ code: 1, stderr: sensitive }).spawnImpl,
    processBoundary({ error: new Error(sensitive) }).spawnImpl,
    () => {
      throw new Error(sensitive);
    },
  ]) {
    await assert.rejects(resetDemoSchema(config, { spawnImpl }), (error) => {
      assert.equal(error.message.includes("secret"), false);
      assert.equal(error.cause, undefined);
      return /schema/.test(error.message);
    });
  }
});

test("final verification executes only verify.sql read-only, then checks Storage downloads", async () => {
  const fake = processBoundary();
  const downloads = [];
  const client = {
    storage: {
      from(bucket) {
        return {
          async download(path) {
            downloads.push([bucket, path]);
            const filename = path.slice("demo/".length);
            const bytes = await readFile(
              new URL(
                `../../supabase/demo/assets/${filename}`,
                import.meta.url,
              ),
            );
            return { data: new Blob([bytes]), error: null };
          },
        };
      },
    },
  };
  await verifyDemo(config, { spawnImpl: fake.spawnImpl, client });
  assert.equal(fake.calls.length, 1);
  assert.equal(fake.calls[0].command, "psql");
  assert.equal(fake.calls[0].options.shell, false);
  assert.ok(fake.calls[0].args.includes("--single-transaction"));
  assert.ok(fake.calls[0].args.includes("ON_ERROR_STOP=1"));
  assert.ok(fake.calls[0].args.includes(`--dbname=${config.databaseUrl}`));
  assert.match(fake.calls[0].input, /^SET TRANSACTION READ ONLY;/);
  assert.match(fake.calls[0].input, /do \$verify\$/);
  assert.doesNotMatch(fake.calls[0].input, /do \$demo\$/);
  assert.deepEqual(downloads, [
    ["leave-documents", "demo/sample-leave-document.pdf"],
    ["employee-documents", "demo/sample-employee-document.pdf"],
  ]);
  const bad = processBoundary({ code: 1 });
  downloads.length = 0;
  await assert.rejects(
    verifyDemo(config, { spawnImpl: bad.spawnImpl, client }),
    /verification/,
  );
  assert.equal(downloads.length, 0);
});

test("default seed phase retains the production loader's atomic SQL contract", async () => {
  const fake = phases();
  const process = processBoundary();
  delete fake.deps.loadSeed;
  await resetDemo(config, { ...fake.deps, spawnImpl: process.spawnImpl });
  assert.equal(process.calls.length, 1);
  assert.ok(process.calls[0].args.includes("--single-transaction"));
  assert.ok(process.calls[0].args.includes("ON_ERROR_STOP=1"));
  assert.match(process.calls[0].input, /2026-12-04T12:00:00\.000Z/);
  assert.match(process.calls[0].input, /do \$demo\$/);
});
