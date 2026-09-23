import { adjustLeaveBalanceSchema } from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { listLeaveBalances, mapLeaveError } from "@/lib/leave/service";

export async function GET(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const { supabase } = await loadAuthorizationRequest(request);
    return successResponse(await listLeaveBalances(supabase), requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const input = await parseJsonBody(request, adjustLeaveBalanceSchema);
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    if (authorizationContext.membership.role !== "OWNER")
      throw new ApiProblem("FORBIDDEN", 403);
    const { data, error } = await supabase.rpc("adjust_leave_balance", {
      p_employee_id: input.employeeId,
      p_leave_type: input.leaveType,
      p_amount_days: input.amountDays,
      p_reason: input.reason,
    });
    if (error) throw mapLeaveError(error);
    return successResponse({ id: data }, requestId, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
