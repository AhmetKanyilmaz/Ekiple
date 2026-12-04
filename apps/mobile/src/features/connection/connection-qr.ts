import {
  isCompatibleServerVersion,
  parseInstallationManifest,
  type InstallationManifestV1,
} from "@workforce/contracts";

const CONNECTION_PREFIX = "EKIPLE-CONNECTION:";

function isLanHost(hostname: string) {
  const host = hostname.replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "::1" ||
    /^127\./.test(host)
  ) {
    return false;
  }
  if (host.endsWith(".local")) return true;
  const parts = host.split(".");
  if (
    parts.length !== 4 ||
    parts.some((part) => !/^\d{1,3}$/.test(part) || Number(part) > 255)
  ) {
    return false;
  }
  const [first, second] = parts.map(Number);
  return (
    first === 10 ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168)
  );
}

export function parseConnectionQr(
  value: string,
  clientVersion = "1.0.0",
): InstallationManifestV1 {
  if (!value.startsWith(CONNECTION_PREFIX)) {
    throw new Error("INVALID_CONNECTION_QR");
  }
  let payload: unknown;
  try {
    payload = JSON.parse(value.slice(CONNECTION_PREFIX.length));
  } catch {
    throw new Error("INVALID_CONNECTION_QR");
  }
  const manifest = parseInstallationManifest(payload);
  if (!isCompatibleServerVersion(clientVersion, manifest.serverVersion)) {
    throw new Error("INCOMPATIBLE_SERVER_VERSION");
  }
  return manifest;
}

export async function fetchConnectionManifest(
  serverUrl: string,
  fetcher: typeof fetch = fetch,
  clientVersion = "1.0.0",
): Promise<InstallationManifestV1> {
  let origin: string;
  try {
    const url = new URL(serverUrl.trim());
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash ||
      (url.protocol === "http:" && !isLanHost(url.hostname)) ||
      /^(localhost|.*\.localhost|127\.|\[?::1\]?)$/.test(url.hostname)
    ) {
      throw new Error("invalid origin");
    }
    origin = url.origin;
  } catch {
    throw new Error("INVALID_SERVER_URL");
  }

  const response = await fetcher(`${origin}/api/v1/installation/manifest`, {
    method: "GET",
    cache: "no-store",
    redirect: "error",
  });
  if (!response.ok) throw new Error("INSTALLATION_MANIFEST_UNAVAILABLE");

  let manifest: InstallationManifestV1;
  try {
    manifest = parseInstallationManifest(await response.json());
  } catch {
    throw new Error("INVALID_INSTALLATION_MANIFEST");
  }
  if (new URL(manifest.apiOrigin).origin !== origin) {
    throw new Error("INSTALLATION_HOST_MISMATCH");
  }
  if (!isCompatibleServerVersion(clientVersion, manifest.serverVersion)) {
    throw new Error("INCOMPATIBLE_SERVER_VERSION");
  }
  return manifest;
}

export function requiresLanAcknowledgement(manifest: InstallationManifestV1) {
  return new URL(manifest.apiOrigin).protocol === "http:";
}
