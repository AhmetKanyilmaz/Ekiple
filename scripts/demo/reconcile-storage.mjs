import { readFile } from "node:fs/promises";

import { createDemoClient } from "./client.mjs";
import { assertDemoResetConfig } from "./config.mjs";

const assets = [
  { bucket: "leave-documents", filename: "sample-leave-document.pdf" },
  { bucket: "employee-documents", filename: "sample-employee-document.pdf" },
];

async function readAssets() {
  return Promise.all(
    assets.map(async (asset) => ({
      ...asset,
      path: `demo/${asset.filename}`,
      bytes: await readFile(
        new URL(
          `../../supabase/demo/assets/${asset.filename}`,
          import.meta.url,
        ),
      ),
    })),
  );
}

function childPath(prefix, name) {
  if (
    typeof name !== "string" ||
    !name ||
    name === "." ||
    name === ".." ||
    /[\\/%\u0000-\u001f\u007f:?#]/.test(name) ||
    !(prefix === "demo" || prefix.startsWith("demo/"))
  )
    throw new Error();
  return `${prefix}/${name}`;
}

async function listDemoObjects(bucket, prefix = "demo", depth = 0) {
  if (depth > 32) throw new Error();
  const paths = [];
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await bucket.list(prefix, {
      limit: 100,
      offset,
      sortBy: { column: "name", order: "asc" },
    });
    if (error || !Array.isArray(data)) throw new Error();
    for (const object of data) {
      const path = childPath(prefix, object.name);
      if (object.id === null)
        paths.push(...(await listDemoObjects(bucket, path, depth + 1)));
      else if (typeof object.id === "string" && object.id) paths.push(path);
      else throw new Error();
    }
    if (data.length < 100) break;
  }
  return paths;
}

/** Reconcile only demo/ descendants. Never empty a bucket or SQL-delete objects. */
export async function reconcileDemoStorage(config, client) {
  assertDemoResetConfig(config);
  try {
    const storage = (client ?? createDemoClient(config)).storage;
    const fixtures = await readAssets();
    const inventories = [];
    for (const asset of fixtures) {
      const { data, error } = await storage.getBucket(asset.bucket);
      const options = {
        public: false,
        fileSizeLimit: 5_242_880,
        allowedMimeTypes: ["application/pdf", "image/jpeg", "image/png"],
      };
      if (error) {
        if (String(error.statusCode) !== "404") throw new Error();
        const created = await storage.createBucket(asset.bucket, options);
        if (created.error) throw new Error();
      } else {
        if (data?.id !== asset.bucket) throw new Error();
        const updated = await storage.updateBucket(asset.bucket, options);
        if (updated.error) throw new Error();
      }
      inventories.push(await listDemoObjects(storage.from(asset.bucket)));
    }
    // Finish pagination before deleting, so offsets cannot skip objects.
    for (const [index, asset] of fixtures.entries()) {
      const bucket = storage.from(asset.bucket);
      for (let start = 0; start < inventories[index].length; start += 100) {
        const { error } = await bucket.remove(
          inventories[index].slice(start, start + 100),
        );
        if (error) throw new Error();
      }
      const { error } = await bucket.upload(asset.path, asset.bytes, {
        contentType: "application/pdf",
        upsert: true,
        cacheControl: "0",
      });
      if (error) throw new Error();
    }
  } catch {
    throw new Error("Demo Storage reconciliation failed.");
  }
}

/** Read back both private fixtures through Storage API and compare full bytes. */
export async function verifyDemoStorage(config, client) {
  assertDemoResetConfig(config);
  try {
    const storage = (client ?? createDemoClient(config)).storage;
    for (const asset of await readAssets()) {
      const { data, error } = await storage
        .from(asset.bucket)
        .download(asset.path);
      if (
        error ||
        !data ||
        !Buffer.from(await data.arrayBuffer()).equals(asset.bytes)
      )
        throw new Error();
    }
  } catch {
    throw new Error("Demo Storage verification failed.");
  }
}
