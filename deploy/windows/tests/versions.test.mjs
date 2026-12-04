import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("Windows appliance records immutable upstream image references", async () => {
  const manifest = JSON.parse(
    await readFile(new URL("../versions.json", import.meta.url), "utf8"),
  );
  assert.match(manifest.supabaseSourceRevision, /^[a-f0-9]{40}$/);
  for (const service of [
    "studio",
    "gateway",
    "auth",
    "rest",
    "realtime",
    "storage",
    "imgproxy",
    "meta",
    "functions",
    "database",
    "pooler",
    "tunnel",
  ]) {
    assert.match(
      manifest.images[service],
      /^[a-z0-9./_-]+:[\w.-]+@sha256:[a-f0-9]{64}$/,
    );
  }
});
