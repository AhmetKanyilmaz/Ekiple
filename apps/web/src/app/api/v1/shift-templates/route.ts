import { createShiftTemplateSchema } from "@workforce/contracts";

import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { requireRole } from "@/lib/auth/role";
import { listShiftTemplates } from "@/lib/shift/list";
import { mapWorkforceCommandError } from "@/lib/workforce/employee";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    requireRole(authorizationContext.membership.role, ["OWNER", "MANAGER"]);
    return successResponse(await listShiftTemplates(supabase), requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const input = await parseJsonBody(request, createShiftTemplateSchema);
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    requireRole(authorizationContext.membership.role, ["OWNER", "MANAGER"]);
    const { error } = await supabase.rpc("create_shift_template", {
      p_branch_id: (input.branchId ?? null) as unknown as string,
      p_name: input.name,
      p_start_time: input.startTime,
      p_end_time: input.endTime,
      p_expected_break_minutes: input.expectedBreakMinutes,
      p_late_tolerance_minutes: input.lateToleranceMinutes,
      p_early_departure_tolerance_minutes: input.earlyDepartureToleranceMinutes,
    });
    if (error) throw mapWorkforceCommandError(error);
    return successResponse({ created: true }, requestId, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
