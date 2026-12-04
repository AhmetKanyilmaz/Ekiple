import "server-only";

import { createClient } from "@supabase/supabase-js";
import type { Database } from "@workforce/contracts";

import { getPublicEnvironment } from "@/lib/env/public";
import { getServerEnvironment } from "@/lib/env/server";

export function createAdminClient() {
  const publicEnvironment = getPublicEnvironment();
  const serverEnvironment = getServerEnvironment();

  return createClient<Database>(
    serverEnvironment.DEMO_MODE
      ? serverEnvironment.SUPABASE_SERVER_URL!
      : publicEnvironment.NEXT_PUBLIC_SUPABASE_URL,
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
