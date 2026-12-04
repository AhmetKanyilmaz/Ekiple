import "server-only";

import { createClient } from "@supabase/supabase-js";
import type { Database } from "@workforce/contracts";

import { getServerSupabaseConfig } from "@/lib/env/runtime-config";
import { getServerEnvironment } from "@/lib/env/server";

export function createAdminClient() {
  const supabaseEnvironment = getServerSupabaseConfig();
  const serverEnvironment = getServerEnvironment();

  return createClient<Database>(
    serverEnvironment.DEMO_MODE
      ? serverEnvironment.SUPABASE_SERVER_URL!
      : supabaseEnvironment.internalUrl,
    serverEnvironment.SUPABASE_SECRET_KEY,
    {
      auth: {
        autoRefreshToken: false,
        detectSessionInUrl: false,
        persistSession: false,
      },
    },
  );
}
