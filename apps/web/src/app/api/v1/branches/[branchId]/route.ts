import { branchIdSchema, updateBranchSchema } from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { requireRole } from "@/lib/auth/role";
import { branchSelect, toBranch } from "@/lib/workforce/branch";

type RouteContext = { params: Promise<{ branchId: string }> };

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: RouteContext) {
  const requestId = resolveRequestId(request.headers);

  try {
    const branchId = parseBranchId((await params).branchId);
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    requireRole(authorizationContext.membership.role, ["OWNER", "MANAGER"]);

    const { data, error } = await supabase
      .from("branches")
      .select(branchSelect)
      .eq("id", branchId)
      .maybeSingle();

    if (error) throw new ApiProblem("INTERNAL_ERROR", 500);
    if (!data) throw new ApiProblem("NOT_FOUND", 404);

    return successResponse(toBranch(data), requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const requestId = resolveRequestId(request.headers);

  try {
    const branchId = parseBranchId((await params).branchId);
    const input = await parseJsonBody(request, updateBranchSchema);
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    requireRole(authorizationContext.membership.role, ["OWNER"]);

    const isActive = input.isActive;
    const { data, error } = await supabase
      .from("branches")
      .update({
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(isActive !== undefined
          ? {
              is_active: isActive,
              deactivated_at: isActive ? null : new Date().toISOString(),
            }
          : {}),
      })
      .eq("id", branchId)
      .select(branchSelect)
      .maybeSingle();

    if (error?.code === "23505") {
      throw new ApiProblem("CONFLICT", 409, { field: "name" });
    }
    if (error) throw new ApiProblem("INTERNAL_ERROR", 500);
    if (!data) throw new ApiProblem("NOT_FOUND", 404);

    return successResponse(toBranch(data), requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

function parseBranchId(input: string) {
  const result = branchIdSchema.safeParse(input);
  if (!result.success) throw new ApiProblem("NOT_FOUND", 404);
  return result.data;
}
