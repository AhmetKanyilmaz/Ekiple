import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const VERSION_PATTERN = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

function assets(version) {
  const match = VERSION_PATTERN.exec(version ?? "");
  if (!match) throw new Error("Release version must use vX.Y.Z SemVer format.");
  return [`Ekiple-Android-${version}.apk`, `Ekiple-Windows-x64-${version}.zip`];
}

const compareAssets = (left, right) => {
  const leftName = left.slice(left.indexOf("  ") + 2);
  const rightName = right.slice(right.indexOf("  ") + 2);
  return leftName < rightName ? -1 : leftName > rightName ? 1 : 0;
};

async function listUnexpected(directory, expected) {
  const allowed = new Set([...expected, "SHA256SUMS.txt"]);
  return (await readdir(directory, { withFileTypes: true }))
    .filter((entry) => !entry.isFile() || !allowed.has(entry.name))
    .map((entry) => entry.name);
}

export async function createChecksums({
  directory = path.join(process.cwd(), "dist"),
  version,
}) {
  const names = assets(version);
  const unexpected = await listUnexpected(directory, names);
  if (unexpected.length)
    throw new Error(`Unexpected release assets: ${unexpected.join(", ")}`);
  const rows = [];
  for (const name of names) {
    const bytes = await readFile(path.join(directory, name)).catch(() => {
      throw new Error(`Required release asset is missing: ${name}`);
    });
    rows.push(`${createHash("sha256").update(bytes).digest("hex")}  ${name}`);
  }
  const manifest = rows.sort(compareAssets).join("\n");
  await writeFile(
    path.join(directory, "SHA256SUMS.txt"),
    `${manifest}\n`,
    "utf8",
  );
  return manifest;
}

export async function verifyChecksums({
  directory = path.join(process.cwd(), "dist"),
  version,
}) {
  const names = assets(version);
  const unexpected = await listUnexpected(directory, names);
  if (unexpected.length)
    throw new Error(
      `Unexpected release assets or checksum entries: ${unexpected.join(", ")}`,
    );
  const expected = await createExpectedManifest(directory, names);
  const actual = await readFile(
    path.join(directory, "SHA256SUMS.txt"),
    "utf8",
  ).catch(() => {
    throw new Error("SHA256SUMS.txt is missing.");
  });
  if (actual !== `${expected}\n`)
    throw new Error("SHA-256 checksum manifest does not match release files.");
}

async function createExpectedManifest(directory, names) {
  const rows = [];
  for (const name of names) {
    const bytes = await readFile(path.join(directory, name)).catch(() => {
      throw new Error(`Required release asset is missing: ${name}`);
    });
    rows.push(`${createHash("sha256").update(bytes).digest("hex")}  ${name}`);
  }
  return rows.sort(compareAssets).join("\n");
}

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
) {
  const versionIndex = process.argv.indexOf("--version");
  const directoryIndex = process.argv.indexOf("--directory");
  const directory =
    directoryIndex >= 0
      ? process.argv[directoryIndex + 1]
      : path.join(process.cwd(), "dist");
  let version =
    versionIndex >= 0
      ? process.argv[versionIndex + 1]
      : process.env.RELEASE_VERSION;
  if (!version) {
    const assetsInDirectory = await readdir(directory);
    const candidates = assetsInDirectory
      .map(
        (name) => /^Ekiple-Windows-x64-(v\d+\.\d+\.\d+)\.zip$/.exec(name)?.[1],
      )
      .filter(Boolean);
    if (candidates.length === 1) version = candidates[0];
  }
  if (!version)
    throw new Error(
      "Usage: node scripts/release/checksums.mjs --version vX.Y.Z [--verify]",
    );
  if (process.argv.includes("--verify"))
    await verifyChecksums({ directory, version });
  else
    process.stdout.write(`${await createChecksums({ directory, version })}\n`);
}
