import { bulkShiftAssignmentSchema } from "@workforce/contracts";

import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { requireRole } from "@/lib/auth/role";
import { createShift } from "@/lib/shift/commands";

export async function POST(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const input = await parseJsonBody(request, bulkShiftAssignmentSchema);
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    requireRole(authorizationContext.membership.role, ["OWNER", "MANAGER"]);
    const results = [];
    for (let index = 0; index < input.assignments.length; index += 1) {
      try {
        const id = await createShift(supabase, input.assignments[index]);
        results.push({ index, status: "CREATED" as const, id });
      } catch {
        results.push({ index, status: "CONFLICT" as const });
      }
    }
    return successResponse(results, requestId, 207);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
