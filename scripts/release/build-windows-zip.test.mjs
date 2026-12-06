import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  buildWindowsZip as buildWindowsZipRaw,
  FIXED_RELEASE_FILES,
  readZipEntries,
} from "./build-windows-zip.mjs";

const imageDigest = `sha256:${"a1".repeat(32)}`;
const imageRepository = "ghcr.io/example/ekiple";
const buildWindowsZip = (options) =>
  buildWindowsZipRaw({ imageRepository, ...options });

async function fixture() {
  const root = await mkdtemp(path.join(os.tmpdir(), "ekiple-release-fixture-"));
  for (const relativePath of [
    ...FIXED_RELEASE_FILES,
    "supabase/migrations/20260101000000_fixture.sql",
  ]) {
    const target = path.join(root, relativePath);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, `fixture for ${relativePath}\n`, "utf8");
  }
  await writeFile(
    path.join(root, "deploy/windows/versions.json"),
    '{"supabase":"self-hosted/v0.8.0"}',
    "utf8",
  );
  return root;
}

test("Windows ZIP is deterministic, sorted, rooted at Ekiple, and injects release metadata", async () => {
  const root = await fixture();
  const output = await mkdtemp(path.join(os.tmpdir(), "ekiple-release-out-"));
  try {
    const first = await buildWindowsZip({
      root,
      outputDirectory: output,
      version: "v1.2.3",
      imageDigest,
    });
    const firstBytes = await readFile(first.path);
    const entries = await readZipEntries(first.path);
    const second = await buildWindowsZip({
      root,
      outputDirectory: output,
      version: "v1.2.3",
      imageDigest,
    });
    assert.deepEqual(await readFile(second.path), firstBytes);
    assert.equal(first.name, "Ekiple-Windows-x64-v1.2.3.zip");
    assert(entries.every((entry) => entry.name.startsWith("Ekiple/")));
    assert.deepEqual(
      entries.map((entry) => entry.name),
      entries.map((entry) => entry.name).toSorted(),
    );
    const release = entries.find(
      (entry) => entry.name === "Ekiple/release.json",
    );
    assert.deepEqual(JSON.parse(release.data.toString("utf8")), {
      version: "1.2.3",
      supabase: "self-hosted/v0.8.0",
      applicationImage: `${imageRepository}@${imageDigest}`,
    });
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(output, { recursive: true, force: true });
  }
});

test("ZIP builder rejects missing or unsafe image repository names", async () => {
  const root = await fixture();
  const output = await mkdtemp(path.join(os.tmpdir(), "ekiple-release-out-"));
  try {
    for (const repository of [
      undefined,
      "ghcr.io/name/app:latest",
      "ghcr.io/name/app\n",
      "ghcr.io/name/app\nEVIL=1",
      "https://example.com/app",
    ]) {
      await assert.rejects(
        () =>
          buildWindowsZipRaw({
            root,
            outputDirectory: output,
            version: "v1.2.3",
            imageDigest,
            imageRepository: repository,
          }),
        /repository/i,
      );
    }
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(output, { recursive: true, force: true });
  }
});

test("ZIP builder refuses archives with no database migrations", async () => {
  const root = await fixture();
  const output = await mkdtemp(path.join(os.tmpdir(), "ekiple-release-out-"));
  try {
    await rm(path.join(root, "supabase/migrations/20260101000000_fixture.sql"));
    await assert.rejects(
      () =>
        buildWindowsZip({
          root,
          outputDirectory: output,
          version: "v1.2.3",
          imageDigest,
        }),
      /migration/i,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(output, { recursive: true, force: true });
  }
});

test("Windows text files use CRLF and archives exclude source, secrets, and generated state", async () => {
  const root = await fixture();
  const output = await mkdtemp(path.join(os.tmpdir(), "ekiple-release-out-"));
  try {
    const { path: archive } = await buildWindowsZip({
      root,
      outputDirectory: output,
      version: "v1.2.3",
      imageDigest,
    });
    const entries = await readZipEntries(archive);
    const paths = entries.map(({ name }) => name);
    assert(paths.includes("Ekiple/LICENSE"));
    const launcher = entries.find(
      ({ name }) => name === "Ekiple/Kurulumu Baslat.bat",
    );
    assert(launcher, "The extracted ZIP must expose a root launcher");
    assert.match(
      launcher.data.toString("utf8"),
      /call "%~dp0deploy\\windows\\Kurulumu Baslat\.bat"/i,
    );
    assert(paths.includes("Ekiple/deploy/windows/compose.yaml"));
    assert(
      paths.includes("Ekiple/supabase/migrations/20260101000000_fixture.sql"),
    );
    assert(
      !paths.some((name) =>
        /(?:^|\/)(?:\.env(?:\.|$)|volumes|backups|node_modules|demo|\.git)(?:\/|$)/i.test(
          name,
        ),
      ),
    );
    for (const entry of entries.filter(({ name }) =>
      /\.(?:bat|ps1|txt)$/i.test(name),
    )) {
      assert.match(entry.data.toString("utf8"), /\r\n/);
      assert.doesNotMatch(entry.data.toString("utf8"), /(?<!\r)\n/);
    }
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(output, { recursive: true, force: true });
  }
});

test("ZIP builder rejects invalid versions and missing appliance files", async () => {
  const root = await fixture();
  const output = await mkdtemp(path.join(os.tmpdir(), "ekiple-release-out-"));
  try {
    await assert.rejects(
      () =>
        buildWindowsZip({
          root,
          outputDirectory: output,
          version: "latest",
          imageDigest,
        }),
      /SemVer/i,
    );
    await assert.rejects(
      () =>
        buildWindowsZip({ root, outputDirectory: output, version: "v1.2.3" }),
      /digest/i,
    );
    await rm(path.join(root, "deploy/windows/compose.yaml"));
    await assert.rejects(
      () =>
        buildWindowsZip({
          root,
          outputDirectory: output,
          version: "v1.2.3",
          imageDigest,
        }),
      /compose.yaml/,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(output, { recursive: true, force: true });
  }
});

test("ZIP builder rejects database credentials and common release tokens", async () => {
  const root = await fixture();
  const output = await mkdtemp(path.join(os.tmpdir(), "ekiple-release-out-"));
  try {
    const target = path.join(root, "deploy/windows/env.template");
    await writeFile(
      target,
      "DATABASE_URL=postgresql://admin:actual-password-123@db.example/app\n",
    );
    await assert.rejects(
      () =>
        buildWindowsZip({
          root,
          outputDirectory: output,
          version: "v1.2.3",
          imageDigest,
        }),
      /secret-like content/i,
    );
    await writeFile(
      target,
      "QR_SIGNING_SECRET=production-signing-secret-value\n",
    );
    await assert.rejects(
      () =>
        buildWindowsZip({
          root,
          outputDirectory: output,
          version: "v1.2.3",
          imageDigest,
        }),
      /secret-like content/i,
    );
    await writeFile(
      target,
      "GITHUB_TOKEN=ghp_abcdefghijklmnopqrstuvwxyz0123456789ABCDEF\n",
    );
    await assert.rejects(
      () =>
        buildWindowsZip({
          root,
          outputDirectory: output,
          version: "v1.2.3",
          imageDigest,
        }),
      /secret-like content/i,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(output, { recursive: true, force: true });
  }
});

test("ZIP secret scan accepts the real appliance configuration files", async () => {
  const root = await fixture();
  const output = await mkdtemp(path.join(os.tmpdir(), "ekiple-release-out-"));
  const sourceRoot = path.resolve(import.meta.dirname, "../..");
  try {
    for (const relativePath of FIXED_RELEASE_FILES.filter(
      (name) =>
        name.startsWith("deploy/windows/config/supabase/") ||
        [
          "deploy/windows/compose.yaml",
          "deploy/windows/compose.public.yaml",
          "deploy/windows/env.template",
        ].includes(name),
    )) {
      await writeFile(
        path.join(root, relativePath),
        await readFile(path.join(sourceRoot, relativePath)),
      );
    }
    await buildWindowsZip({
      root,
      outputDirectory: output,
      version: "v1.2.3",
      imageDigest,
    });
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(output, { recursive: true, force: true });
  }
});
