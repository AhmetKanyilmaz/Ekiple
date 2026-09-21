import {
  correctionRequestStatusSchema,
  submitCorrectionRequestSchema,
} from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import {
  listCorrectionRequests,
  mapCorrectionError,
} from "@/lib/correction/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const rawStatus = new URL(request.url).searchParams.get("status");
    const status = rawStatus
      ? correctionRequestStatusSchema.safeParse(rawStatus)
      : null;
    if (status && !status.success) throw new ApiProblem("INVALID_REQUEST", 400);
    const { supabase } = await loadAuthorizationRequest(request);
    return successResponse(
      await listCorrectionRequests(supabase, status?.data),
      requestId,
    );
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const input = await parseJsonBody(request, submitCorrectionRequestSchema);
    const { supabase } = await loadAuthorizationRequest(request);
    const { data, error } = await supabase.rpc("submit_correction_request", {
      p_request_type: input.requestType,
      p_attendance_session_id: input.attendanceSessionId as string,
      p_shift_assignment_id: input.shiftAssignmentId as string,
      p_requested_check_in_at: input.requestedCheckInAt as string,
      p_requested_check_out_at: input.requestedCheckOutAt as string,
      p_reason: input.reason,
    });
    if (error) throw mapCorrectionError(error);
    return successResponse({ id: data }, requestId, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
