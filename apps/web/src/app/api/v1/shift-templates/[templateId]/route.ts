import { z } from "zod";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { requireRole } from "@/lib/auth/role";
import { mapWorkforceCommandError } from "@/lib/workforce/employee";

const inputSchema = z.object({ isActive: z.boolean() }).strict();
type RouteContext = { params: Promise<{ templateId: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  const requestId = resolveRequestId(request.headers);
  try {
    const templateId = z
      .string()
      .uuid()
      .safeParse((await params).templateId);
    if (!templateId.success) throw new ApiProblem("NOT_FOUND", 404);
    const input = await parseJsonBody(request, inputSchema);
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    requireRole(authorizationContext.membership.role, ["OWNER", "MANAGER"]);
    const { error } = await supabase.rpc("set_shift_template_active", {
      p_template_id: templateId.data,
      p_is_active: input.isActive,
    });
    if (error) throw mapWorkforceCommandError(error);
    return successResponse({ updated: true }, requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
