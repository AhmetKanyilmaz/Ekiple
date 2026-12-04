import {
  installationManifestV1Schema,
  type InstallationManifestV1,
} from "@workforce/contracts";

export const INSTALLATION_STORAGE_KEY = "ekiple.installation.v1";

export function loadInstallationConfig(): InstallationManifestV1 | null {
  try {
    const stored = globalThis.localStorage?.getItem(INSTALLATION_STORAGE_KEY);
    if (!stored) return null;
    const parsed: unknown = JSON.parse(stored);
    const result = installationManifestV1Schema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function getApiOrigin(): string {
  const manifest = loadInstallationConfig();
  if (!manifest) throw new Error("INSTALLATION_NOT_CONFIGURED");
  return manifest.apiOrigin;
}

export function saveInstallationConfig(value: unknown): InstallationManifestV1 {
  const manifest = installationManifestV1Schema.parse(value);
  globalThis.localStorage.setItem(
    INSTALLATION_STORAGE_KEY,
    JSON.stringify(manifest),
  );
  return manifest;
}

export async function clearInstallationConfig(): Promise<void> {
  globalThis.localStorage?.removeItem(INSTALLATION_STORAGE_KEY);
}
