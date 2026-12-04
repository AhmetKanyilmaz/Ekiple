import { createOwnerOrganizationSchema } from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { createAuthenticatedRequestClient } from "@/lib/auth/request-client";
import { assertDemoOperationAllowed } from "@/lib/demo/policy";

export async function POST(request: Request) {
  const requestId = resolveRequestId(request.headers);

  try {
    assertDemoOperationAllowed("organization.bootstrap");
    const input = await parseJsonBody(request, createOwnerOrganizationSchema);
    const { supabase } = await createAuthenticatedRequestClient(request);
    const { data, error } = await supabase.rpc("create_owner_organization", {
      p_name: input.organizationName,
    });

    if (error?.code === "23505") {
      throw new ApiProblem("CONFLICT", 409);
    }
    if (error?.code === "42501") {
      throw new ApiProblem("FORBIDDEN", 403);
    }
    if (error?.code === "23514") {
      throw new ApiProblem("INVALID_REQUEST", 400, {
        fields: ["organizationName"],
      });
    }
    if (error || !data) {
      throw new ApiProblem("INTERNAL_ERROR", 500);
    }

    return successResponse({ organizationId: data }, requestId, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
