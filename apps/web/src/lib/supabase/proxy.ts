import { createServerClient } from "@supabase/ssr";
import type { Database } from "@workforce/contracts";
import { NextResponse, type NextRequest } from "next/server";

import { getServerSupabaseConfig } from "@/lib/env/runtime-config";

export async function updateSession(request: NextRequest) {
  const environment = getServerSupabaseConfig();
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    environment.internalUrl,
    environment.publishableKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headersToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });

          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
          Object.entries(headersToSet).forEach(([name, value]) => {
            response.headers.set(name, value);
          });
        },
      },
    },
  );

  await supabase.auth.getClaims();

  return response;
}
