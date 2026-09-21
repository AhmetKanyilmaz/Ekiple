import { createBranchSchema } from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { requireRole } from "@/lib/auth/role";
import { branchSelect, toBranch } from "@/lib/workforce/branch";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = resolveRequestId(request.headers);

  try {
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    requireRole(authorizationContext.membership.role, ["OWNER", "MANAGER"]);

    const { data, error } = await supabase
      .from("branches")
      .select(branchSelect)
      .order("is_active", { ascending: false })
      .order("name");

    if (error) {
      throw new ApiProblem("INTERNAL_ERROR", 500);
    }

    return successResponse(data.map(toBranch), requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = resolveRequestId(request.headers);

  try {
    const input = await parseJsonBody(request, createBranchSchema);
    const { supabase, user, authorizationContext } =
      await loadAuthorizationRequest(request);
    requireRole(authorizationContext.membership.role, ["OWNER"]);

    const { data, error } = await supabase
      .from("branches")
      .insert({
        organization_id: authorizationContext.organization.id,
        name: input.name,
        address: input.address ?? null,
        description: input.description ?? null,
        created_by: user.id,
      })
      .select(branchSelect)
      .single();

    if (error?.code === "23505") {
      throw new ApiProblem("CONFLICT", 409, { field: "name" });
    }

    if (error) {
      throw new ApiProblem("INTERNAL_ERROR", 500);
    }

    return successResponse(toBranch(data), requestId, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
