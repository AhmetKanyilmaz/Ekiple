import "server-only";

import {
  installationManifestV1Schema,
  type InstallationManifestV1,
} from "@workforce/contracts";

import { parseServerSupabaseConfig } from "@/lib/env/runtime-config";

export function buildInstallationManifest(
  environment: Record<string, string | undefined> = process.env,
): InstallationManifestV1 {
  const runtime = parseServerSupabaseConfig(environment);
  return installationManifestV1Schema.parse({
    prefix: "EKIPLE-CONNECTION",
    version: 1,
    installationId: environment.INSTALLATION_ID,
    installationName: environment.INSTALLATION_NAME,
    apiOrigin: runtime.appUrl,
    supabaseOrigin: runtime.publicUrl,
    publishableKey: runtime.publishableKey,
    serverVersion: environment.APP_VERSION,
  });
}

export function getInstallationManifest(): InstallationManifestV1 {
  return buildInstallationManifest(process.env);
}
