import { pushDeviceIdSchema } from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";

type RouteContext = { params: Promise<{ deviceId: string }> };

export async function DELETE(request: Request, { params }: RouteContext) {
  const requestId = resolveRequestId(request.headers);
  try {
    const id = pushDeviceIdSchema.safeParse((await params).deviceId);
    if (!id.success) throw new ApiProblem("NOT_FOUND", 404);
    const { supabase } = await loadAuthorizationRequest(request);
    const { error } = await supabase.rpc("revoke_push_device", {
      p_device_id: id.data,
    });
    if (error?.code === "P0002") throw new ApiProblem("NOT_FOUND", 404);
    if (error) throw new ApiProblem("INTERNAL_ERROR", 500);
    return successResponse({ id: id.data, revoked: true }, requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
