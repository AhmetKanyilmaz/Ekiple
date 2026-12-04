import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@workforce/contracts";

import { getBrowserSupabaseConfig } from "@/lib/env/runtime-config";

export function createClient() {
  const environment = getBrowserSupabaseConfig();

  return createBrowserClient<Database>(
    environment.supabaseOrigin,
    environment.publishableKey,
  );
}
