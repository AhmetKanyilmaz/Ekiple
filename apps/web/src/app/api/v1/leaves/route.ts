import {
  leaveRequestStatusSchema,
  submitLeaveRequestSchema,
} from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { listLeaveRequests, mapLeaveError } from "@/lib/leave/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const rawStatus = new URL(request.url).searchParams.get("status");
    const status = rawStatus
      ? leaveRequestStatusSchema.safeParse(rawStatus)
      : null;
    if (status && !status.success) throw new ApiProblem("INVALID_REQUEST", 400);
    const { supabase } = await loadAuthorizationRequest(request);
    return successResponse(
      await listLeaveRequests(supabase, status?.data),
      requestId,
    );
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const input = await parseJsonBody(request, submitLeaveRequestSchema);
    const { supabase } = await loadAuthorizationRequest(request);
    const { data, error } = await supabase.rpc("submit_leave_request", {
      p_leave_type: input.leaveType,
      p_start_date: input.startDate,
      p_end_date: input.endDate,
      p_portion: input.portion,
      p_reason: input.reason,
    });
    if (error) throw mapLeaveError(error);
    return successResponse({ id: data }, requestId, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
