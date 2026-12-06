import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

import { verifyApk } from "./verify-apk.mjs";

const configPath = new URL("../../apps/mobile/app.config.ts", import.meta.url);
const easPath = new URL("../../apps/mobile/eas.json", import.meta.url);

async function loadExpoConfig(environment) {
  const source = await readFile(configPath, "utf8");
  const compiled = source.replace("export default", "module.exports =");
  const module = { exports: {} };
  vm.runInNewContext(compiled, { module, process: { env: environment } });
  const exports = module.exports;
  return exports({ config: {} });
}

test("Expo config pins package id, release version, camera, scheme, and EAS identity", async () => {
  const config = await loadExpoConfig({
    RELEASE_VERSION: "1.2.3",
    EXPO_OWNER: "ekiple-team",
    EXPO_PROJECT_ID: "12345678-1234-4234-8234-123456789012",
  });

  assert.equal(config.expo.android.package, "com.ekiple.app");
  assert.equal(config.expo.version, "1.2.3");
  assert.equal(config.expo.scheme, "calisan-yonetimi");
  assert.equal(config.expo.owner, "ekiple-team");
  assert.equal(
    config.expo.extra.eas.projectId,
    "12345678-1234-4234-8234-123456789012",
  );
  assert.match(config.expo.plugins[0][1].cameraPermission, /kamera/i);
  assert.doesNotMatch(JSON.stringify(config), /SUPABASE|API_URL|service_role/i);
});

test("release config accepts local builds without EAS and rejects invalid identities", async () => {
  await assert.rejects(() => loadExpoConfig({ RELEASE_VERSION: "v1.2" }));
  const local = await loadExpoConfig({ RELEASE_VERSION: "1.2.3" });
  assert.equal(local.expo.version, "1.2.3");
  await assert.rejects(() =>
    loadExpoConfig({ RELEASE_VERSION: "1.2.3", EXPO_OWNER: "ekiple" }),
  );
});

test("production APK profile produces a signed installable APK", async () => {
  const eas = JSON.parse(await readFile(easPath, "utf8"));
  assert.equal(eas.build["production-apk"].android.buildType, "apk");
  assert.equal(eas.build["production-apk"].credentialsSource, "remote");
  assert.equal(eas.cli.appVersionSource, "local");
});

test("APK verification accepts matching package, version, and protected fingerprint", async () => {
  const commands = [];
  await verifyApk({
    path: "release.apk",
    expectedPackage: "com.ekiple.app",
    expectedVersion: "1.2.3",
    expectedCertificateSha256: "A1".repeat(32),
    execFile: async (command, args) => {
      commands.push([command, ...args]);
      if (command === "aapt") {
        return {
          stdout:
            "package: name='com.ekiple.app' versionName='1.2.3' versionCode='42'",
          stderr: "",
        };
      }
      return {
        stdout: `Verifies\nSigner #1 certificate SHA-256 digest: ${"A1".repeat(32)}`,
        stderr: "",
      };
    },
  });
  assert.deepEqual(
    commands.map(([command]) => command),
    ["aapt", "apksigner"],
  );
});

test("APK verification rejects multiple signer certificates", async () => {
  await assert.rejects(
    () =>
      verifyApk({
        path: "release.apk",
        expectedPackage: "com.ekiple.app",
        expectedVersion: "1.2.3",
        expectedCertificateSha256: "A1".repeat(32),
        execFile: async (command) =>
          command === "aapt"
            ? {
                stdout: "package: name='com.ekiple.app' versionName='1.2.3'",
                stderr: "",
              }
            : {
                stdout: `Signer #1 certificate SHA-256 digest: ${"A1".repeat(32)}\nSigner #2 certificate SHA-256 digest: ${"A1".repeat(32)}`,
                stderr: "",
              },
      }),
    /exactly one signer/i,
  );
});

test("APK verification rejects package, version, fingerprint mismatch, or unsigned output", async () => {
  const apk = {
    path: "release.apk",
    expectedPackage: "com.ekiple.app",
    expectedVersion: "1.2.3",
    expectedCertificateSha256: "A1".repeat(32),
    execFile: async (command) => ({
      stdout:
        command === "aapt"
          ? "package: name='wrong.app' versionName='1.2.4'"
          : `Signer #1 certificate SHA-256 digest: ${"B2".repeat(32)}`,
      stderr: "",
    }),
  };
  await assert.rejects(verifyApk(apk), /package/i);
  await assert.rejects(
    verifyApk({ ...apk, expectedPackage: "wrong.app" }),
    /version/i,
  );
  await assert.rejects(
    verifyApk({
      ...apk,
      expectedPackage: "wrong.app",
      expectedVersion: "1.2.4",
    }),
    /certificate/i,
  );
  await assert.rejects(
    verifyApk({
      ...apk,
      expectedPackage: "wrong.app",
      expectedVersion: "1.2.4",
      execFile: async () => {
        throw new Error("signature check failed");
      },
    }),
  );
});
