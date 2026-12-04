import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { parsers } from "prettier/plugins/yaml";

import { readDemoResetConfig } from "./config.mjs";
import {
  discoverMigrationPaths,
  resetDemo,
  resetDemoSchema,
  verifyDemo,
} from "./reset.mjs";
import { demoEnvironment, processBoundary } from "./test-support.mjs";

const config = readDemoResetConfig(demoEnvironment());

test("README separates the pending shared demo from clean Windows ZIP and APK downloads", async () => {
  const readme = await readFile(
    new URL("../../README.md", import.meta.url),
    "utf8",
  );
  const demo = readme.split(/^## Canlı Demo\r?$/m)[1]?.split(/^## /m)[0];
  assert.ok(demo, "README must expose a Canlı Demo entry point");
  assert.match(demo, /<DEMO_WEB_URL>/);
  assert.match(demo, /owner@workforce-demo\.invalid/);
  assert.match(demo, /saatlik|saatte bir/i);
  assert.match(demo, /paylaşılan/i);
  assert.match(demo, /sentetik/i);
  assert.match(demo, /gerçek veri girmeyin/i);
  assert.match(demo, /Task 8/);
  assert.match(demo, /\[Windows ZIP\]\(#windows-zip-ve-android-apk\)/);
  assert.match(demo, /\[Android APK\]\(#windows-zip-ve-android-apk\)/);
  assert.match(readme, /^## Windows ZIP ve Android APK$/m);
  assert.match(readme, /Ekiple-Windows-x64-vX\.Y\.Z\.zip/);
  assert.match(readme, /Ekiple-Android-vX\.Y\.Z\.apk/);
  assert.match(
    readme,
    /https:\/\/github\.com\/<OWNER>\/<REPO>\/releases\/download\/vX\.Y\.Z\//,
  );
  assert.doesNotMatch(
    readme,
    /CalisanDemo!2026|(?:owner|manager|employee)@demo\.local/,
  );
});

test("self-host instructions keep demo seed and credentials outside the default installation", async () => {
  const selfHost = await readFile(
    new URL("../../docs/self-hosting.md", import.meta.url),
    "utf8",
  );
  assert.match(selfHost, /DEMO_MODE=false/);
  assert.match(selfHost, /supabase\/demo\/seed\.sql[^\n]*yüklemez/);
  assert.match(selfHost, /temiz/i);
  assert.doesNotMatch(
    selfHost,
    /(?:psql|\biwr\b|\bsource\b)[^\n]*supabase\/demo\/seed\.sql/,
  );
  assert.doesNotMatch(
    selfHost,
    /CalisanDemo!2026|(?:owner|manager|employee)@demo\.local/,
  );
});

test("environment templates default to ordinary mode and list deployment-only names without assignments", async () => {
  const deploymentOnly = [
    "DEMO_OWNER_USER_ID",
    "DEMO_PROJECT_REF",
    "EXPECTED_DEMO_PROJECT_REF",
    "PRODUCTION_PROJECT_REF",
    "DEMO_DATABASE_URL",
    "DEMO_SUPABASE_URL",
    "DEMO_SERVICE_ROLE_KEY",
    "DEMO_OWNER_EMAIL",
    "DEMO_OWNER_PASSWORD",
  ];
  for (const path of ["../../.env.example", "../../apps/web/.env.example"]) {
    const example = await readFile(new URL(path, import.meta.url), "utf8");
    assert.match(example, /^DEMO_MODE=false$/m);
    for (const key of deploymentOnly) {
      assert.match(example, new RegExp(`^#.*\\b${key}\\b`, "m"));
      assert.doesNotMatch(
        example,
        new RegExp(`^\\s*(?:#\\s*)?${key}\\s*=`, "m"),
      );
    }
    assert.doesNotMatch(
      example,
      /@(?:demo\.local|workforce-demo\.invalid)|CalisanDemo!2026/,
    );
  }
});

// Project the real YAML AST from the pinned formatter, without a second parser
// dependency. Reject unsupported YAML constructs instead of ignoring them.
async function workflow(name) {
  const source = await readFile(
    new URL(`../../.github/workflows/${name}`, import.meta.url),
    "utf8",
  );
  function value(node) {
    if (!node) return null;
    assert.ok(
      !node.anchor && !node.tag,
      "Workflow aliases/tags are not supported",
    );
    if (["mapping", "flowMapping"].includes(node.type)) {
      const entries = node.children.map((item) => item.children.map(value));
      assert.equal(new Set(entries.map(([key]) => key)).size, entries.length);
      return Object.fromEntries(entries);
    }
    if (["sequence", "flowSequence"].includes(node.type))
      return node.children.map(value);
    if (
      [
        "mappingKey",
        "mappingValue",
        "sequenceItem",
        "flowSequenceItem",
        "documentBody",
      ].includes(node.type)
    )
      return value(node.children[0]);
    if (node.type === "plain") {
      if (node.value === "false") return false;
      if (node.value === "true") return true;
      return node.value;
    }
    assert.ok(
      ["quoteSingle", "quoteDouble", "blockLiteral", "blockFolded"].includes(
        node.type,
      ),
      `Unsupported YAML node ${node.type}`,
    );
    return node.value;
  }
  const ast = parsers.yaml.parse(source);
  assert.equal(ast.children.length, 1);
  return value(
    ast.children[0].children.find((node) => node.type === "documentBody"),
  );
}

test("remote reset is scheduled, serialized, protected, and verified with least privilege", async () => {
  const reset = await workflow("demo-reset.yml");
  assert.deepEqual(Object.keys(reset.on).sort(), [
    "schedule",
    "workflow_dispatch",
  ]);
  assert.deepEqual(reset.on.schedule, [{ cron: "7 * * * *" }]);
  assert.deepEqual(reset.permissions, { contents: "read" });
  assert.deepEqual(reset.concurrency, {
    group: "public-demo-reset",
    "cancel-in-progress": false,
  });
  assert.deepEqual(Object.keys(reset.jobs), ["reset"]);
  const job = reset.jobs.reset;
  assert.equal(job.environment, "public-demo");
  assert.equal(job.permissions, undefined);
  assert.equal(reset.env, undefined);
  assert.equal(job.env, undefined);
  const steps = job.steps;
  for (const step of steps.filter((step) => step.uses)) {
    assert.match(step.uses, /@(?:v\d+\.\d+\.\d+|[a-f0-9]{40})$/);
    assert.doesNotMatch(step.uses, /upload-artifact/);
  }
  assert.equal(
    steps.find((step) => step.uses?.startsWith("actions/checkout@")).with[
      "persist-credentials"
    ],
    false,
  );
  assert.equal(
    steps.find((step) => step.uses?.startsWith("actions/setup-node@")).with[
      "node-version-file"
    ],
    ".node-version",
  );
  const install = steps.findIndex(
    (step) => step.run === "pnpm install --frozen-lockfile",
  );
  const tests = steps.findIndex((step) => step.run === "pnpm demo:test");
  const remote = steps.findIndex((step) =>
    step.run?.includes("pnpm demo:reset"),
  );
  assert.ok(install >= 0 && tests > install && remote > tests);
  assert.deepEqual(steps[remote].run.trim().split("\n"), [
    "pnpm demo:reset",
    "pnpm demo:verify",
  ]);
  assert.equal(steps[remote].shell, "bash");
  assert.deepEqual(steps[remote].env, {
    DEMO_PROJECT_REF: "${{ secrets.DEMO_PROJECT_REF }}",
    EXPECTED_DEMO_PROJECT_REF: "${{ secrets.EXPECTED_DEMO_PROJECT_REF }}",
    PRODUCTION_PROJECT_REF: "${{ secrets.PRODUCTION_PROJECT_REF }}",
    DEMO_DATABASE_URL: "${{ secrets.DEMO_DATABASE_URL }}",
    DEMO_SUPABASE_URL: "${{ vars.DEMO_SUPABASE_URL }}",
    DEMO_SERVICE_ROLE_KEY: "${{ secrets.DEMO_SERVICE_ROLE_KEY }}",
    DEMO_OWNER_EMAIL: "${{ vars.DEMO_OWNER_EMAIL }}",
    DEMO_OWNER_PASSWORD: "${{ secrets.DEMO_OWNER_PASSWORD }}",
  });
  for (const [index, step] of steps.entries()) {
    if (index !== remote)
      assert.doesNotMatch(
        JSON.stringify(step),
        /secrets\.|pnpm demo:(reset|verify)/,
      );
    assert.equal(step["continue-on-error"], undefined);
  }
  const packageJson = JSON.parse(
    await readFile(new URL("../../package.json", import.meta.url), "utf8"),
  );
  assert.equal(packageJson.devDependencies.supabase, "2.117.0");
  assert.equal(
    (
      await readFile(new URL("../../.node-version", import.meta.url), "utf8")
    ).trim(),
    "22.20.0",
  );
  assert.ok(
    steps.some((step) =>
      step.run?.includes('test "$(pnpm exec supabase --version)" = "2.117.0"'),
    ),
  );
});

test("ordinary CI runs demo tests in a job with no remote environment or secrets", async () => {
  const ci = await workflow("ci.yml");
  const job = ci.jobs["demo-local"];
  assert.ok(job, "CI must include the isolated local demo test job");
  assert.equal(job.environment, undefined);
  assert.equal(job.env, undefined);
  assert.doesNotMatch(JSON.stringify(ci), /secrets\.|pnpm demo:(reset|verify)/);
  assert.ok(
    job.steps.some((step) => step.run === "pnpm install --frozen-lockfile"),
  );
  assert.ok(job.steps.some((step) => step.run === "pnpm demo:test"));
});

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
