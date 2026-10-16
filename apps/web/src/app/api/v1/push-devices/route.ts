import {
  registerPushDeviceSchema,
  type PushDevice,
} from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { enforceRateLimit } from "@/lib/qr/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const { supabase } = await loadAuthorizationRequest(request);
    const { data, error } = await supabase
      .from("push_devices")
      .select(
        "id, platform, device_label, last_seen_at, revoked_at, created_at, updated_at",
      )
      .order("last_seen_at", { ascending: false });
    if (error) throw new ApiProblem("INTERNAL_ERROR", 500);
    return successResponse(data.map(mapDevice), requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const input = await parseJsonBody(request, registerPushDeviceSchema);
    const { supabase, user } = await loadAuthorizationRequest(request);
    await enforceRateLimit(supabase, `push-device:${user.id}`, 10, 60);
    const { data: deviceId, error } = await supabase.rpc(
      "register_push_device",
      {
        p_expo_push_token: input.expoPushToken,
        p_platform: input.platform,
        p_device_label: input.deviceLabel ?? null,
      },
    );
    if (error) throw mapPushDeviceError(error);
    if (!deviceId) throw new ApiProblem("INTERNAL_ERROR", 500);
    const { data, error: readError } = await supabase
      .from("push_devices")
      .select(
        "id, platform, device_label, last_seen_at, revoked_at, created_at, updated_at",
      )
      .eq("id", deviceId)
      .single();
    if (readError) throw new ApiProblem("INTERNAL_ERROR", 500);
    return successResponse(mapDevice(data), requestId, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

function mapDevice(row: {
  id: string;
  platform: "IOS" | "ANDROID";
  device_label: string | null;
  last_seen_at: string;
  revoked_at: string | null;
}): PushDevice {
  return {
    id: row.id,
    platform: row.platform,
    deviceLabel: row.device_label,
    lastSeenAt: row.last_seen_at,
    revokedAt: row.revoked_at,
  };
}

function mapPushDeviceError(error: { code?: string }) {
  if (error.code === "22023") return new ApiProblem("INVALID_REQUEST", 400);
  if (error.code === "42501") return new ApiProblem("FORBIDDEN", 403);
  if (error.code === "23505") return new ApiProblem("CONFLICT", 409);
  return new ApiProblem("INTERNAL_ERROR", 500);
}
