import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { getServerEnvironment } from "@/lib/env/server";
import {
  createQrChallenge,
  parseCredential,
  sha256Bytea,
} from "@/lib/qr/crypto";
import { enforceRateLimit, requestNetworkKey } from "@/lib/qr/rate-limit";
import { createPublicClient } from "@/lib/supabase/public";

const displayPattern = /^Display\s+(.+)$/i;

export async function POST(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const match = request.headers.get("authorization")?.match(displayPattern);
    const credential = match ? parseCredential(match[1]) : null;
    if (!credential) throw new ApiProblem("AUTH_REQUIRED", 401);
    const supabase = createPublicClient();
    await enforceRateLimit(
      supabase,
      `display:${credential.id}:${requestNetworkKey(request)}`,
      30,
      60,
    );
    const { data, error } = await supabase.rpc("authenticate_qr_display", {
      p_device_id: credential.id,
      p_credential_hash: sha256Bytea(credential.secret),
    });
    const display = data?.[0];
    if (error || !display) throw new ApiProblem("AUTH_INVALID", 401);
    const challenge = createQrChallenge(
      display.entry_point_id,
      display.security_version,
      getServerEnvironment().QR_SIGNING_SECRET,
    );
    return successResponse(
      {
        ...challenge,
        entryPointId: display.entry_point_id,
        entryPointName: display.entry_point_name,
        branchId: display.branch_id,
        branchName: display.branch_name,
        serverTime: new Date().toISOString(),
      },
      requestId,
    );
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
