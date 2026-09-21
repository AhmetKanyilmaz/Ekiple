import { createClient } from "@supabase/supabase-js";
import type { Database } from "@workforce/contracts";
import type { User } from "@supabase/supabase-js";

import { ApiProblem } from "@/lib/api/problem";
import { getPublicEnvironment } from "@/lib/env/public";
import { createClient as createServerClient } from "@/lib/supabase/server";

const bearerTokenPattern = /^Bearer\s+(.+)$/i;

export async function createAuthenticatedRequestClient(request?: Request) {
  const authorizationHeader = request?.headers.get("authorization");
  const bearerMatch = authorizationHeader?.match(bearerTokenPattern);

  if (bearerMatch) {
    const accessToken = bearerMatch[1];
    const environment = getPublicEnvironment();
    const supabase = createClient<Database>(
      environment.NEXT_PUBLIC_SUPABASE_URL,
      environment.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      {
        auth: {
          autoRefreshToken: false,
          detectSessionInUrl: false,
          persistSession: false,
        },
        global: {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      },
    );

    const user = await getVerifiedUser(() =>
      supabase.auth.getUser(accessToken),
    );

    return { supabase, user };
  }

  const supabase = await createServerClient();
  const user = await getVerifiedUser(() => supabase.auth.getUser());

  return { supabase, user };
}

async function getVerifiedUser(
  loadUser: () => Promise<{
    data: { user: User | null };
    error: { message: string } | null;
  }>,
) {
  const { data, error } = await loadUser();

  if (error || !data.user) {
    throw new ApiProblem("AUTH_REQUIRED", 401);
  }

  return data.user;
}
