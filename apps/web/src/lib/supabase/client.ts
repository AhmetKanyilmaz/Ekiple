import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@workforce/contracts";

import { getPublicEnvironment } from "@/lib/env/public";

export function createClient() {
  const environment = getPublicEnvironment();

  return createBrowserClient<Database>(
    environment.NEXT_PUBLIC_SUPABASE_URL,
    environment.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}
