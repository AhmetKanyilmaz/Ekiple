import { z } from "zod";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { requireRole } from "@/lib/auth/role";
import { mapWorkforceCommandError } from "@/lib/workforce/employee";

type RouteContext = { params: Promise<{ deviceId: string }> };

export async function DELETE(request: Request, { params }: RouteContext) {
  const requestId = resolveRequestId(request.headers);
  try {
    const id = z
      .string()
      .uuid()
      .safeParse((await params).deviceId);
    if (!id.success) throw new ApiProblem("NOT_FOUND", 404);
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    requireRole(authorizationContext.membership.role, ["OWNER", "MANAGER"]);
    const { error } = await supabase.rpc("revoke_qr_display", {
      p_device_id: id.data,
    });
    if (error) throw mapWorkforceCommandError(error);
    return successResponse({ revoked: true }, requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
