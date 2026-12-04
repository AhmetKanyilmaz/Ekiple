import "server-only";

import { getInstallationManifest } from "@/lib/installation/manifest";

export async function GET() {
  try {
    return Response.json(getInstallationManifest(), {
      headers: { "cache-control": "private, no-store, max-age=0" },
    });
  } catch {
    return Response.json(
      { error: { code: "INSTALLATION_NOT_CONFIGURED" } },
      {
        status: 503,
        headers: { "cache-control": "private, no-store, max-age=0" },
      },
    );
  }
}
