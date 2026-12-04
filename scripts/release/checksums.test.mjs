import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { createChecksums, verifyChecksums } from "./checksums.mjs";

test("checksum manifest covers exactly the versioned Windows ZIP and Android APK", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "ekiple-checksums-"));
  try {
    await writeFile(
      path.join(directory, "Ekiple-Windows-x64-v1.2.3.zip"),
      "zip bytes",
    );
    await writeFile(
      path.join(directory, "Ekiple-Android-v1.2.3.apk"),
      "apk bytes",
    );
    const manifest = await createChecksums({ directory, version: "v1.2.3" });
    assert.equal(manifest.split("\n").length, 2);
    assert.match(
      manifest,
      /^[a-f0-9]{64}  Ekiple-Android-v1\.2\.3\.apk\n[a-f0-9]{64}  Ekiple-Windows-x64-v1\.2\.3\.zip$/,
    );
    await verifyChecksums({ directory, version: "v1.2.3" });
    await writeFile(path.join(directory, "SHA256SUMS.txt"), "extra\n");
    await assert.rejects(
      () => verifyChecksums({ directory, version: "v1.2.3" }),
      /checksum/i,
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("checksum generation rejects missing or extra release assets and invalid versions", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "ekiple-checksums-"));
  try {
    await writeFile(
      path.join(directory, "Ekiple-Windows-x64-v1.2.3.zip"),
      "zip",
    );
    await assert.rejects(
      () => createChecksums({ directory, version: "v1.2.3" }),
      /APK/i,
    );
    await assert.rejects(
      () => createChecksums({ directory, version: "latest" }),
      /SemVer/i,
    );
    await writeFile(path.join(directory, "Ekiple-Android-v1.2.3.apk"), "apk");
    await writeFile(path.join(directory, "extra.txt"), "unexpected");
    await assert.rejects(
      () => createChecksums({ directory, version: "v1.2.3" }),
      /extra/i,
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
