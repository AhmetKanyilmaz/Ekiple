import { endAssignmentSchema } from "@workforce/contracts";
import { z } from "zod";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { requireRole } from "@/lib/auth/role";
import { mapWorkforceCommandError } from "@/lib/workforce/employee";

type RouteContext = { params: Promise<{ assignmentId: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  const requestId = resolveRequestId(request.headers);
  try {
    const assignmentId = z
      .string()
      .uuid()
      .safeParse((await params).assignmentId);
    if (!assignmentId.success) throw new ApiProblem("NOT_FOUND", 404);
    const input = await parseJsonBody(request, endAssignmentSchema);
    const { supabase, user, authorizationContext } =
      await loadAuthorizationRequest(request);
    requireRole(authorizationContext.membership.role, ["OWNER"]);

    const { data, error } = await supabase
      .from("manager_branch_assignments")
      .update({ end_date: input.endDate, ended_by: user.id })
      .eq("id", assignmentId.data)
      .is("end_date", null)
      .select("id")
      .maybeSingle();
    if (error) throw mapWorkforceCommandError(error);
    if (!data) throw new ApiProblem("NOT_FOUND", 404);

    return successResponse({ ended: true }, requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
