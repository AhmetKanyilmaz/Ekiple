import "server-only";

import { ApiProblem } from "../api/problem";
import { getServerSupabaseConfig } from "../env/runtime-config";
import { getDemoEnvironment } from "../env/server";

/** Admin signs against the upstream; downloads must use the public gateway. */
export function publicStorageUrl(signedUrl: string): string {
  if (!getDemoEnvironment().DEMO_MODE) return signedUrl;
  const signed = new URL(signedUrl);
  if (
    signed.origin !== new URL(process.env.SUPABASE_SERVER_URL ?? "").origin ||
    !signed.pathname.startsWith("/storage/v1/object/sign/")
  ) {
    throw new ApiProblem("INTERNAL_ERROR", 500);
  }
  const gateway = new URL(getServerSupabaseConfig().publicUrl);
  gateway.pathname = signed.pathname;
  gateway.search = signed.search;
  return gateway.toString();
}
