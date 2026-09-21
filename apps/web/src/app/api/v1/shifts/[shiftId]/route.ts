import { z } from "zod";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { requireRole } from "@/lib/auth/role";
import { mapWorkforceCommandError } from "@/lib/workforce/employee";

type RouteContext = { params: Promise<{ shiftId: string }> };

export async function DELETE(request: Request, { params }: RouteContext) {
  const requestId = resolveRequestId(request.headers);
  try {
    const shiftId = z
      .string()
      .uuid()
      .safeParse((await params).shiftId);
    if (!shiftId.success) throw new ApiProblem("NOT_FOUND", 404);
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    requireRole(authorizationContext.membership.role, ["OWNER", "MANAGER"]);
    const { error } = await supabase.rpc("cancel_shift_assignment", {
      p_shift_id: shiftId.data,
    });
    if (error) throw mapWorkforceCommandError(error);
    return successResponse({ cancelled: true }, requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
