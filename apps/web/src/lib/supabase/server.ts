import { createServerClient } from "@supabase/ssr";
import type { Database } from "@workforce/contracts";
import { cookies } from "next/headers";

import { getServerSupabaseConfig } from "@/lib/env/runtime-config";

export async function createClient() {
  const cookieStore = await cookies();
  const environment = getServerSupabaseConfig();

  return createServerClient<Database>(
    environment.internalUrl,
    environment.publishableKey,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // Server Components cannot write cookies. The proxy refreshes them.
          }
        },
      },
    },
  );
}
