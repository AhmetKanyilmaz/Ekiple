import { createClient } from "@supabase/supabase-js";
import type { Database } from "@workforce/contracts";

import { getServerSupabaseConfig } from "@/lib/env/runtime-config";

export function createPublicClient() {
  const environment = getServerSupabaseConfig();
  return createClient<Database>(
    environment.internalUrl,
    environment.publishableKey,
    {
      auth: {
        autoRefreshToken: false,
        detectSessionInUrl: false,
        persistSession: false,
      },
    },
  );
}
