import assert from "node:assert/strict";
import { inspect } from "node:util";
import test from "node:test";

import { assertDemoResetConfig, readDemoResetConfig } from "./config.mjs";
import { demoEnvironment } from "./test-support.mjs";

test("requires all seven explicit demo settings without revealing their values", () => {
  for (const key of Object.keys(demoEnvironment()).filter(
    (key) => key !== "PRODUCTION_PROJECT_REF",
  )) {
    for (const value of [undefined, "", "   "]) {
      assert.throws(() =>
        readDemoResetConfig(demoEnvironment({ [key]: value })),
      );
    }
  }
});

test("rejects mismatched, production, and malformed project references", () => {
  for (const overrides of [
    { EXPECTED_DEMO_PROJECT_REF: "differentprojectrefx" },
    { PRODUCTION_PROJECT_REF: "abcdefghijklmnopqrst" },
    { DEMO_PROJECT_REF: "../danger", EXPECTED_DEMO_PROJECT_REF: "../danger" },
  ]) {
    assert.throws(() => readDemoResetConfig(demoEnvironment(overrides)));
  }
});

test("binds both remote URLs to the guarded project, without URL overrides", () => {
  for (const DEMO_SUPABASE_URL of [
    "http://abcdefghijklmnopqrst.supabase.co",
    "https://zyxwvutsrqponmlkjihgf.supabase.co",
    "https://abcdefghijklmnopqrst.supabase.co.evil.invalid",
    "https://secret@abcdefghijklmnopqrst.supabase.co",
    "https://abcdefghijklmnopqrst.supabase.co/path",
  ]) {
    assert.throws(() =>
      readDemoResetConfig(demoEnvironment({ DEMO_SUPABASE_URL })),
    );
  }
  for (const DEMO_DATABASE_URL of [
    "not a url",
    "https://db.abcdefghijklmnopqrst.supabase.co/postgres",
    "postgresql://postgres:secret@db.zyxwvutsrqponmlkjihgf.supabase.co/postgres",
    "postgresql://postgres.wrong:secret@aws-0-eu-central-1.pooler.supabase.com/postgres",
    "postgresql://postgres:secret@db.abcdefghijklmnopqrst.supabase.co/postgres?host=production.invalid",
    "postgresql://postgres:%bad@db.abcdefghijklmnopqrst.supabase.co/postgres",
  ]) {
    assert.throws(() =>
      readDemoResetConfig(demoEnvironment({ DEMO_DATABASE_URL })),
    );
  }
});

test("accepts direct and pooler connections only for the matched demo ref", () => {
  for (const DEMO_DATABASE_URL of [
    demoEnvironment().DEMO_DATABASE_URL,
    "postgresql://postgres.abcdefghijklmnopqrst:database-secret@aws-0-eu-central-1.pooler.supabase.com:6543/postgres",
  ]) {
    const config = readDemoResetConfig(demoEnvironment({ DEMO_DATABASE_URL }));
    assert.equal(config.projectRef, "abcdefghijklmnopqrst");
    assert.equal(config.databaseUrl, DEMO_DATABASE_URL);
    assert.equal(config.ownerEmail, "owner@workforce-demo.invalid");
    assert.equal(Object.isFrozen(config), true);
    assert.doesNotThrow(() => assertDemoResetConfig(config));
    assert.throws(() => assertDemoResetConfig({ ...config }));
  }
});

test("requires the fixed synthetic owner email consumed by the tenant seed", () => {
  for (const DEMO_OWNER_EMAIL of [
    "owner@example.com",
    "owner@invalid",
    "other@workforce-demo.invalid",
    "owner@workforce-demo.invalid.evil.com",
  ]) {
    assert.throws(() =>
      readDemoResetConfig(demoEnvironment({ DEMO_OWNER_EMAIL })),
    );
  }
});

test("never exposes secrets in errors, JSON, or console inspection", () => {
  const env = demoEnvironment();
  const config = readDemoResetConfig(env);
  let error;
  try {
    readDemoResetConfig({ ...env, DEMO_SUPABASE_URL: env.DEMO_OWNER_PASSWORD });
  } catch (caught) {
    error = caught;
  }
  const output = JSON.stringify(config) + inspect(config) + inspect(error);
  for (const secret of [
    env.DEMO_DATABASE_URL,
    "database-secret",
    env.DEMO_SERVICE_ROLE_KEY,
    env.DEMO_OWNER_PASSWORD,
  ]) {
    assert.equal(output.includes(secret), false);
  }
});
