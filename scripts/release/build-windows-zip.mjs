import { createHash } from "node:crypto";
import { readdir, readFile, mkdir, writeFile } from "node:fs/promises";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const FIXED_RELEASE_FILES = [
  "LICENSE",
  "deploy/windows/compose.yaml",
  "deploy/windows/compose.public.yaml",
  "deploy/windows/config/supabase/LICENSE",
  "deploy/windows/config/supabase/api/envoy/envoy.yaml",
  "deploy/windows/config/supabase/api/envoy/cds.yaml",
  "deploy/windows/config/supabase/api/envoy/lds.template.yaml",
  "deploy/windows/config/supabase/api/envoy/docker-entrypoint.sh",
  "deploy/windows/config/supabase/realtime/docker-entrypoint.sh",
  "deploy/windows/config/supabase/db/realtime.sql",
  "deploy/windows/config/supabase/db/webhooks.sql",
  "deploy/windows/config/supabase/db/roles.sql",
  "deploy/windows/config/supabase/db/jwt.sql",
  "deploy/windows/config/supabase/db/_supabase.sql",
  "deploy/windows/config/supabase/db/logs.sql",
  "deploy/windows/config/supabase/db/pooler.sql",
  "deploy/windows/env.template",
  "deploy/windows/versions.json",
  "deploy/windows/README-KURULUM.txt",
  "deploy/windows/Kurulumu Baslat.bat",
  "deploy/windows/Ekiple-Yonetim.ps1",
  "deploy/windows/modules/Ekiple.Install.psm1",
  "deploy/windows/modules/Ekiple.Migrations.psm1",
  "deploy/windows/modules/Ekiple.Secrets.psm1",
  "deploy/windows/modules/Ekiple.Health.psm1",
  "deploy/windows/modules/Ekiple.Operations.psm1",
  "deploy/windows/tools/update-manifest.schema.json",
];

const DENIED_PATH =
  /(?:^|\/)(?:\.env(?:\.|$)|volumes|backups|node_modules|demo|\.git)(?:\/|$)/i;
const SECRET_CONTENT =
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\bsb_secret_[a-z0-9_-]{12,}|\beyJ[a-zA-Z0-9_-]{20,}\.[a-zA-Z0-9_-]{20,}\.[a-zA-Z0-9_-]{10,}|\bpostgres(?:ql)?:\/\/[^\s/:@]+:[^@\s$]{8,}@|\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b|\bAKIA[0-9A-Z]{16}\b|\b[A-Z][A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|PRIVATE_KEY)[ \t]*[:=][ \t]*(?!\$\{|<|your[_-]|replace|change.?me|example)[A-Za-z0-9_./+=:-]{12,}/i;
const WINDOWS_TEXT = /\.(?:bat|ps1|txt)$/i;
const RELEASE_VERSION = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const compareText = (left, right) => (left < right ? -1 : left > right ? 1 : 0);

function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function versionValue(version) {
  const match = RELEASE_VERSION.exec(version ?? "");
  if (!match) throw new Error("Release version must use vX.Y.Z SemVer format.");
  return match[0].slice(1);
}

async function migrationFiles(root) {
  const directory = path.join(root, "supabase", "migrations");
  const files = await readdir(directory, { withFileTypes: true });
  const migrations = files
    .filter((entry) => entry.isFile() && entry.name.endsWith(".sql"))
    .map((entry) => path.posix.join("supabase/migrations", entry.name))
    .sort();
  if (migrations.length === 0)
    throw new Error("At least one database migration is required.");
  return migrations;
}

function makeZip(entries) {
  const localRecords = [];
  const centralRecords = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const compressed = deflateRawSync(entry.data, { level: 9 });
    const crc = crc32(entry.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(33, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(entry.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    localRecords.push(local, name, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x0314, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(33, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(entry.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centralRecords.push(central, name);
    offset += local.length + name.length + compressed.length;
  }

  const centralDirectory = Buffer.concat(centralRecords);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat([...localRecords, centralDirectory, end]);
}

export async function readZipEntries(archivePath) {
  return readZipBytes(await readFile(archivePath));
}

function readZipBytes(archive) {
  let endOffset = -1;
  for (
    let index = archive.length - 22;
    index >= Math.max(0, archive.length - 65557);
    index -= 1
  ) {
    if (archive.readUInt32LE(index) === 0x06054b50) {
      endOffset = index;
      break;
    }
  }
  if (endOffset < 0)
    throw new Error("Invalid ZIP archive: end record not found.");
  const count = archive.readUInt16LE(endOffset + 10);
  let cursor = archive.readUInt32LE(endOffset + 16);
  const entries = [];
  for (let index = 0; index < count; index += 1) {
    if (archive.readUInt32LE(cursor) !== 0x02014b50)
      throw new Error("Invalid ZIP central directory.");
    const method = archive.readUInt16LE(cursor + 10);
    const compressedSize = archive.readUInt32LE(cursor + 20);
    const size = archive.readUInt32LE(cursor + 24);
    const expectedCrc = archive.readUInt32LE(cursor + 16);
    const nameLength = archive.readUInt16LE(cursor + 28);
    const extraLength = archive.readUInt16LE(cursor + 30);
    const commentLength = archive.readUInt16LE(cursor + 32);
    const localOffset = archive.readUInt32LE(cursor + 42);
    const name = archive
      .subarray(cursor + 46, cursor + 46 + nameLength)
      .toString("utf8");
    if (archive.readUInt32LE(localOffset) !== 0x04034b50)
      throw new Error("Invalid ZIP local record.");
    const localNameLength = archive.readUInt16LE(localOffset + 26);
    const localExtraLength = archive.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = archive.subarray(dataStart, dataStart + compressedSize);
    const data = method === 8 ? inflateRawSync(compressed) : compressed;
    if (data.length !== size) throw new Error("Invalid ZIP entry size.");
    if (crc32(data) !== expectedCrc)
      throw new Error("Invalid ZIP entry checksum.");
    entries.push({ name, data });
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

export async function buildWindowsZip({
  root = process.cwd(),
  outputDirectory,
  version,
  imageDigest,
  imageRepository,
}) {
  const semver = versionValue(version);
  if (!/^sha256:[a-f0-9]{64}$/i.test(imageDigest ?? "")) {
    throw new Error(
      "An immutable SHA-256 application image digest is required.",
    );
  }
  if (
    !/^ghcr\.io\/[a-z0-9]+(?:[._-][a-z0-9]+)*(?:\/[a-z0-9]+(?:[._-][a-z0-9]+)*)+$/.test(
      imageRepository ?? "",
    )
  ) {
    throw new Error("A valid GHCR application image repository is required.");
  }
  const files = [
    ...FIXED_RELEASE_FILES,
    ...(await migrationFiles(root)),
  ].sort();
  const entries = [];
  for (const relativePath of files) {
    const normalized = relativePath.replaceAll("\\", "/");
    if (path.isAbsolute(relativePath) || normalized.split("/").includes("..")) {
      throw new Error(`Unsafe release path: ${relativePath}`);
    }
    const absolutePath = path.join(root, relativePath);
    let data;
    try {
      data = await readFile(absolutePath);
    } catch {
      throw new Error(`Required release file is missing: ${relativePath}`);
    }
    if (DENIED_PATH.test(normalized))
      throw new Error(`Denied release path: ${normalized}`);
    if (SECRET_CONTENT.test(data.toString("utf8")))
      throw new Error(`Secret-like content found in ${normalized}`);
    if (WINDOWS_TEXT.test(normalized)) {
      data = Buffer.from(data.toString("utf8").replace(/\r?\n/g, "\r\n"));
    }
    entries.push({ name: `Ekiple/${normalized}`, data });
  }

  let versions;
  try {
    versions = JSON.parse(
      (
        await readFile(path.join(root, "deploy/windows/versions.json"))
      ).toString("utf8"),
    );
  } catch {
    throw new Error("deploy/windows/versions.json must contain valid JSON.");
  }
  const release = Buffer.from(
    `${JSON.stringify({ ...versions, version: semver, applicationImage: `${imageRepository}@${imageDigest.toLowerCase()}` }, null, 2)}\n`,
  );
  entries.push({ name: "Ekiple/release.json", data: release });
  entries.push({
    name: "Ekiple/Kurulumu Baslat.bat",
    data: Buffer.from(
      '@echo off\r\ncall "%~dp0deploy\\windows\\Kurulumu Baslat.bat"\r\n',
      "utf8",
    ),
  });
  entries.sort((left, right) => compareText(left.name, right.name));

  const archiveData = makeZip(entries);
  const verifiedEntries = await verifyArchiveBytes(archiveData);
  if (verifiedEntries.some((entry) => !entry.name.startsWith("Ekiple/"))) {
    throw new Error("Archive contains an entry outside the Ekiple root.");
  }
  const output = outputDirectory ?? path.join(root, "dist");
  await mkdir(output, { recursive: true });
  const name = `Ekiple-Windows-x64-v${semver}.zip`;
  const archivePath = path.join(output, name);
  await writeFile(archivePath, archiveData);
  return {
    name,
    path: archivePath,
    sha256: createHash("sha256").update(archiveData).digest("hex"),
  };
}

async function verifyArchiveBytes(data) {
  const entries = readZipBytes(data);
  if (
    entries.some((entry) =>
      DENIED_PATH.test(entry.name.replace(/^Ekiple\//, "")),
    )
  ) {
    throw new Error("Archive contains a denied path.");
  }
  if (
    entries.some((entry) => SECRET_CONTENT.test(entry.data.toString("utf8")))
  ) {
    throw new Error("Archive contains secret-like content.");
  }
  return entries;
}

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
) {
  const versionIndex = process.argv.indexOf("--version");
  const version =
    versionIndex >= 0 ? process.argv[versionIndex + 1] : undefined;
  const imageDigest = process.env.EKIPLE_IMAGE_DIGEST;
  const imageRepository = process.env.EKIPLE_IMAGE_REPOSITORY;
  if (!version)
    throw new Error(
      "Usage: node scripts/release/build-windows-zip.mjs --version vX.Y.Z",
    );
  const result = await buildWindowsZip({
    version,
    imageDigest,
    imageRepository,
  });
  process.stdout.write(`${result.path}\nSHA-256 ${result.sha256}\n`);
}
