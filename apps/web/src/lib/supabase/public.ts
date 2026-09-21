import { createClient } from "@supabase/supabase-js";
import type { Database } from "@workforce/contracts";

import { getPublicEnvironment } from "@/lib/env/public";

export function createPublicClient() {
  const environment = getPublicEnvironment();
  return createClient<Database>(
    environment.NEXT_PUBLIC_SUPABASE_URL,
    environment.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      auth: {
        autoRefreshToken: false,
        detectSessionInUrl: false,
        persistSession: false,
      },
    },
  );
}
