import { execFile as execFileCallback } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { fileURLToPath } from "node:url";

const execFileDefault = promisify(execFileCallback);

export async function verifyApk({
  path,
  expectedPackage,
  expectedVersion,
  expectedCertificateSha256,
  execFile = execFileDefault,
}) {
  if (!path || !expectedPackage || !expectedVersion) {
    throw new Error(
      "APK path, expected package, and expected version are required.",
    );
  }
  const expectedFingerprint =
    expectedCertificateSha256 ?? process.env.ANDROID_CERTIFICATE_SHA256;
  if (!/^(?:[0-9a-f]{2}:?){32}$/i.test(expectedFingerprint ?? "")) {
    throw new Error(
      "A protected Android certificate SHA-256 fingerprint is required.",
    );
  }

  const { stdout: badging } = await execFile("aapt", ["dump", "badging", path]);
  const packageMatch = badging.match(/package:\s+name='([^']+)'/);
  const versionMatch = badging.match(/versionName='([^']+)'/);
  if (!packageMatch || !versionMatch)
    throw new Error("APK package metadata is missing or unreadable.");
  if (packageMatch[1] !== expectedPackage)
    throw new Error("APK package id does not match release metadata.");
  if (versionMatch[1] !== expectedVersion)
    throw new Error("APK version does not match the release tag.");

  const { stdout: signature } = await execFile("apksigner", [
    "verify",
    "--print-certs",
    path,
  ]);
  const signerFingerprints = [
    ...signature.matchAll(
      /Signer #\d+ certificate SHA-256 digest:\s*([0-9a-f:]+)/gi,
    ),
  ];
  const normalize = (value) => value.replaceAll(":", "").toLowerCase();
  if (signerFingerprints.length !== 1)
    throw new Error("APK must have exactly one signer certificate.");
  if (!signerFingerprints[0])
    throw new Error("APK is unsigned or has no readable signer certificate.");
  if (normalize(signerFingerprints[0][1]) !== normalize(expectedFingerprint)) {
    throw new Error(
      "APK signing certificate does not match protected release metadata.",
    );
  }
}

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
) {
  const option = (name) => {
    const index = process.argv.indexOf(name);
    return index < 0 ? undefined : process.argv[index + 1];
  };
  const apkPath = option("--path");
  const releaseVersion = option("--version") ?? process.env.RELEASE_VERSION;
  await verifyApk({
    path: apkPath,
    expectedPackage: option("--package") ?? "com.ekiple.app",
    expectedVersion: releaseVersion?.replace(/^v/, ""),
  });
  process.stdout.write(
    "APK package, version, and signing certificate verified.\n",
  );
}
