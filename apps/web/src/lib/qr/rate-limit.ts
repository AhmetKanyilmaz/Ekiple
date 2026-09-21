import type { Database } from "@workforce/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";

import { ApiProblem } from "@/lib/api/problem";

import { sha256Bytea } from "./crypto";

export async function enforceRateLimit(
  supabase: SupabaseClient<Database>,
  key: string,
  limit: number,
  windowSeconds: number,
) {
  const { data, error } = await supabase.rpc("check_api_rate_limit", {
    p_key_hash: sha256Bytea(key),
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) throw new ApiProblem("INTERNAL_ERROR", 500);
  if (!data) throw new ApiProblem("RATE_LIMITED", 429);
}

export function requestNetworkKey(request: Request) {
  const forwarded = request.headers
    .get("x-forwarded-for")
    ?.split(",")[0]
    ?.trim();
  return forwarded || "unknown-network";
}
