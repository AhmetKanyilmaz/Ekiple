import { execFile as execFileCallback } from "node:child_process";
import { promisify } from "node:util";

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
  const fingerprintMatch = signature.match(
    /Signer #1 certificate SHA-256 digest:\s*([0-9a-f:]+)/i,
  );
  const normalize = (value) => value.replaceAll(":", "").toLowerCase();
  if (!fingerprintMatch)
    throw new Error("APK is unsigned or has no readable signer certificate.");
  if (normalize(fingerprintMatch[1]) !== normalize(expectedFingerprint)) {
    throw new Error(
      "APK signing certificate does not match protected release metadata.",
    );
  }
}
