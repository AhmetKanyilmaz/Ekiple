import { attendanceTransitionInputSchema } from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import {
  getAttendanceSession,
  mapAttendanceCommandError,
} from "@/lib/attendance/service";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { enforceRateLimit } from "@/lib/qr/rate-limit";

export async function POST(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const input = await parseJsonBody(request, attendanceTransitionInputSchema);
    const { supabase, user } = await loadAuthorizationRequest(request);
    await enforceRateLimit(supabase, `attendance:${user.id}`, 10, 60);
    const { data: sessionId, error } = await supabase.rpc(
      "attendance_break_start",
      { p_idempotency_key: input.idempotencyKey },
    );
    if (error) throw mapAttendanceCommandError(error);
    if (!sessionId) throw new ApiProblem("INTERNAL_ERROR", 500);
    return successResponse(
      await getAttendanceSession(supabase, sessionId),
      requestId,
    );
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
