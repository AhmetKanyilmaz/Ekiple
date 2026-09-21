import { configureQrEntryPointSchema } from "@workforce/contracts";
import { z } from "zod";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { requireRole } from "@/lib/auth/role";
import { mapWorkforceCommandError } from "@/lib/workforce/employee";

type RouteContext = { params: Promise<{ entryPointId: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  const requestId = resolveRequestId(request.headers);
  try {
    const id = z
      .string()
      .uuid()
      .safeParse((await params).entryPointId);
    if (!id.success) throw new ApiProblem("NOT_FOUND", 404);
    const input = await parseJsonBody(request, configureQrEntryPointSchema);
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    requireRole(authorizationContext.membership.role, ["OWNER", "MANAGER"]);
    const { error } = await supabase.rpc("configure_qr_entry_point", {
      p_entry_point_id: id.data,
      p_is_active: input.isActive,
      p_rotate_security: input.rotateSecurity,
    });
    if (error) throw mapWorkforceCommandError(error);
    return successResponse({ updated: true }, requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
