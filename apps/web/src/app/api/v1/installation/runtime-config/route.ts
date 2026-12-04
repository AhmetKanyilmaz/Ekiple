import "server-only";

import { getServerSupabaseConfig } from "@/lib/env/runtime-config";

export async function GET() {
  const config = getServerSupabaseConfig();
  return Response.json(
    {
      apiOrigin: config.appUrl,
      supabaseOrigin: config.publicUrl,
      publishableKey: config.publishableKey,
      version: 1,
    },
    { headers: { "cache-control": "no-store, max-age=0" } },
  );
}
