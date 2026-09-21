import {
  createShiftAssignmentSchema,
  shiftScheduleQuerySchema,
} from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { requireRole } from "@/lib/auth/role";
import { createShift } from "@/lib/shift/commands";
import { listShiftAssignments } from "@/lib/shift/list";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const url = new URL(request.url);
    const parsed = shiftScheduleQuerySchema.safeParse({
      from: url.searchParams.get("from"),
      to: url.searchParams.get("to"),
      branchId: url.searchParams.get("branchId") ?? undefined,
    });
    if (!parsed.success) throw new ApiProblem("INVALID_REQUEST", 400);
    const from = new Date(`${parsed.data.from}T00:00:00Z`);
    const to = new Date(`${parsed.data.to}T00:00:00Z`);
    if (to < from || to.getTime() - from.getTime() > 62 * 86_400_000) {
      throw new ApiProblem("INVALID_REQUEST", 400);
    }
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    requireRole(authorizationContext.membership.role, [
      "OWNER",
      "MANAGER",
      "EMPLOYEE",
    ]);
    return successResponse(
      await listShiftAssignments(
        supabase,
        parsed.data.from,
        parsed.data.to,
        parsed.data.branchId,
      ),
      requestId,
    );
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const input = await parseJsonBody(request, createShiftAssignmentSchema);
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    requireRole(authorizationContext.membership.role, ["OWNER", "MANAGER"]);
    const shiftId = await createShift(supabase, input);
    return successResponse({ id: shiftId }, requestId, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
