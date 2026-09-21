import { pairQrDisplaySchema } from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import {
  asCredential,
  parseCredential,
  randomSecret,
  sha256Bytea,
} from "@/lib/qr/crypto";
import { enforceRateLimit, requestNetworkKey } from "@/lib/qr/rate-limit";
import { createPublicClient } from "@/lib/supabase/public";

export async function POST(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const input = await parseJsonBody(request, pairQrDisplaySchema);
    const pairing = parseCredential(input.pairingToken);
    if (!pairing) throw new ApiProblem("INVALID_REQUEST", 400);
    const supabase = createPublicClient();
    await enforceRateLimit(
      supabase,
      `pair:${requestNetworkKey(request)}`,
      20,
      60,
    );
    const deviceSecret = randomSecret();
    const { data, error } = await supabase.rpc("consume_qr_pairing_link", {
      p_link_id: pairing.id,
      p_token_hash: sha256Bytea(pairing.secret),
      p_device_name: input.deviceName,
      p_credential_hash: sha256Bytea(deviceSecret),
    });
    const result = data?.[0];
    if (error || !result) throw new ApiProblem("INVALID_REQUEST", 400);
    return successResponse(
      {
        deviceId: result.device_id,
        entryPointId: result.entry_point_id,
        entryPointName: result.entry_point_name,
        credential: asCredential(result.device_id, deviceSecret),
      },
      requestId,
      201,
    );
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
