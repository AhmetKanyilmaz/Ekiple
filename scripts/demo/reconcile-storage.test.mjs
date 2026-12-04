import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { readDemoResetConfig } from "./config.mjs";
import {
  reconcileDemoStorage,
  verifyDemoStorage,
} from "./reconcile-storage.mjs";
import { demoEnvironment } from "./test-support.mjs";

const config = readDemoResetConfig(demoEnvironment());
const buckets = ["leave-documents", "employee-documents"];

function storageBoundary({ missing = false, badName, failure } = {}) {
  const state = new Map();
  const calls = [];
  if (!missing)
    for (const bucket of buckets)
      state.set(bucket, {
        public: true,
        objects: new Map([
          ["unrelated/keep.pdf", Buffer.from("preserve")],
          ["demo/old.pdf", Buffer.from("old")],
          ["demo/nested/old.pdf", Buffer.from("old nested")],
          ...Array.from({ length: 105 }, (_, i) => [
            `demo/page-${i}.pdf`,
            Buffer.from("old"),
          ]),
        ]),
      });
  const error = (method) =>
    failure === method
      ? { message: config.serviceRoleKey, statusCode: "500" }
      : null;
  const storage = {
    async getBucket(bucket) {
      calls.push(["getBucket", bucket]);
      return {
        data: state.has(bucket)
          ? { id: bucket, name: bucket, public: state.get(bucket).public }
          : null,
        error:
          error("getBucket") ??
          (state.has(bucket) ? null : { statusCode: "404" }),
      };
    },
    async createBucket(bucket, options) {
      calls.push(["createBucket", bucket, options]);
      state.set(bucket, { public: options.public, objects: new Map() });
      return { data: { name: bucket }, error: error("createBucket") };
    },
    async updateBucket(bucket, options) {
      calls.push(["updateBucket", bucket, options]);
      state.get(bucket).public = options.public;
      return { data: { name: bucket }, error: error("updateBucket") };
    },
    from(bucket) {
      return {
        async list(prefix, { limit, offset, sortBy }) {
          calls.push(["list", bucket, prefix, offset]);
          assert.ok(prefix === "demo" || prefix.startsWith("demo/"));
          assert.deepEqual(sortBy, { column: "name", order: "asc" });
          if (badName)
            return {
              data: [{ name: badName, id: "malicious", metadata: {} }],
              error: null,
            };
          const entries = new Map();
          for (const path of state.get(bucket).objects.keys()) {
            if (!path.startsWith(`${prefix}/`)) continue;
            const relative = path.slice(prefix.length + 1);
            const name = relative.split("/")[0];
            entries.set(name, {
              name,
              id: relative.includes("/") ? null : `id-${name}`,
              metadata: relative.includes("/")
                ? null
                : { mimetype: "application/pdf" },
            });
          }
          return {
            data: [...entries.values()]
              .sort((a, b) => a.name.localeCompare(b.name))
              .slice(offset, offset + limit),
            error: error("list"),
          };
        },
        async remove(paths) {
          calls.push(["remove", bucket, paths]);
          for (const path of paths) state.get(bucket).objects.delete(path);
          return { data: [], error: error("remove") };
        },
        async upload(path, bytes, options) {
          calls.push(["upload", bucket, path, options]);
          state.get(bucket).objects.set(path, Buffer.from(bytes));
          return {
            data: { path, fullPath: `${bucket}/${path}`, id: "uploaded" },
            error: error("upload"),
          };
        },
        async download(path) {
          calls.push(["download", bucket, path]);
          const bytes = state.get(bucket)?.objects.get(path);
          return {
            data: bytes ? new Blob([bytes], { type: "application/pdf" }) : null,
            error: error("download"),
          };
        },
      };
    },
  };
  return { client: { storage }, state, calls };
}

test("removes only demo descendants across folders and pages, restoring private buckets and deterministic PDFs", async () => {
  const fake = storageBoundary();
  await reconcileDemoStorage(config, fake.client);
  for (const [index, bucket] of buckets.entries()) {
    const filename =
      index === 0
        ? "sample-leave-document.pdf"
        : "sample-employee-document.pdf";
    const state = fake.state.get(bucket);
    assert.equal(state.public, false);
    assert.deepEqual([...state.objects.keys()].sort(), [
      `demo/${filename}`,
      "unrelated/keep.pdf",
    ]);
    const bytes = await readFile(
      new URL(`../../supabase/demo/assets/${filename}`, import.meta.url),
    );
    assert.deepEqual(state.objects.get(`demo/${filename}`), bytes);
    assert.match(bytes.toString(), /^%PDF-/);
  }
  const removes = fake.calls.filter(([method]) => method === "remove");
  assert.equal(removes.flatMap((call) => call[2]).length, 214);
  assert.ok(
    removes.every((call) => call[2].every((path) => path.startsWith("demo/"))),
  );
  for (const call of fake.calls.filter(([method]) => method === "upload")) {
    assert.deepEqual(call[3], {
      contentType: "application/pdf",
      upsert: true,
      cacheControl: "0",
    });
  }
  const baseline = structuredClone(fake.state);
  await reconcileDemoStorage(config, fake.client);
  assert.deepEqual(structuredClone(fake.state), baseline);
  await verifyDemoStorage(config, fake.client);
});

test("creates missing private buckets and verifies independently downloadable content", async () => {
  const fake = storageBoundary({ missing: true });
  await reconcileDemoStorage(config, fake.client);
  assert.equal(
    fake.calls.filter(([method]) => method === "createBucket").length,
    2,
  );
  await verifyDemoStorage(config, fake.client);
  fake.state
    .get("leave-documents")
    .objects.set("demo/sample-leave-document.pdf", Buffer.from("corrupt"));
  await assert.rejects(verifyDemoStorage(config, fake.client), /Storage/);
});

test("rejects path escapes returned by Storage before removing any objects", async () => {
  for (const badName of [
    "..",
    ".",
    "../outside",
    "nested/../../outside",
    "\\outside",
    "%2e%2e",
    "%252e%252e",
    "/outside",
    "https:outside",
    "bad\0name",
  ]) {
    const fake = storageBoundary({ badName });
    await assert.rejects(reconcileDemoStorage(config, fake.client), /Storage/);
    assert.equal(
      fake.calls.filter(
        ([method]) => method === "remove" || method === "upload",
      ).length,
      0,
    );
  }
});

test("fails closed on Storage errors without mistaking outages for missing buckets or exposing secrets", async () => {
  for (const failure of [
    "getBucket",
    "createBucket",
    "updateBucket",
    "list",
    "remove",
    "upload",
    "download",
  ]) {
    const fake = storageBoundary({
      missing: failure === "createBucket",
      failure,
    });
    const action =
      failure === "download" ? verifyDemoStorage : reconcileDemoStorage;
    await assert.rejects(action(config, fake.client), (error) => {
      assert.match(error.message, /Storage/);
      assert.equal(error.message.includes(config.serviceRoleKey), false);
      assert.equal(error.cause, undefined);
      return true;
    });
    if (failure === "getBucket") assert.equal(fake.calls.length, 1);
  }
});

test("rejects unvalidated configuration for both Storage entry points", async () => {
  await assert.rejects(reconcileDemoStorage({}, {}), /validated/);
  await assert.rejects(verifyDemoStorage({}, {}), /validated/);
});
