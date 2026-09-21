import type { Database } from "@workforce/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";

import { ApiProblem } from "@/lib/api/problem";
import { getServerEnvironment } from "@/lib/env/server";
import { parseQrChallenge, verifyQrChallenge } from "@/lib/qr/crypto";
import { enforceRateLimit, requestNetworkKey } from "@/lib/qr/rate-limit";

export async function validateAttendanceQr(
  request: Request,
  supabase: SupabaseClient<Database>,
  userId: string,
  token: string,
) {
  await enforceRateLimit(supabase, `attendance:${userId}`, 10, 60);
  const parsed = parseQrChallenge(token);
  if (!parsed) {
    await enforceRateLimit(
      supabase,
      `invalid-qr:${userId}:${requestNetworkKey(request)}`,
      5,
      60,
    );
    throw new ApiProblem("QR_INVALID", 400);
  }
  const { data, error } = await supabase.rpc("resolve_attendance_qr_context", {
    p_entry_point_id: parsed.entryPointId,
  });
  const context = data?.[0];
  if (
    error ||
    !context ||
    !verifyQrChallenge(
      token,
      parsed.entryPointId,
      context.security_version,
      getServerEnvironment().QR_SIGNING_SECRET,
    )
  ) {
    throw new ApiProblem("QR_INVALID", 400);
  }
  return {
    entryPointId: parsed.entryPointId,
    securityVersion: context.security_version,
  };
}
