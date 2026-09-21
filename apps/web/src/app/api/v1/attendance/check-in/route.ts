import { checkInInputSchema } from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { validateAttendanceQr } from "@/lib/attendance/qr";
import {
  getAttendanceSession,
  mapAttendanceCommandError,
} from "@/lib/attendance/service";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";

export async function POST(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const input = await parseJsonBody(request, checkInInputSchema);
    const { supabase, user } = await loadAuthorizationRequest(request);
    const qr = await validateAttendanceQr(
      request,
      supabase,
      user.id,
      input.qrToken,
    );
    const { data: sessionId, error } = await supabase.rpc(
      "attendance_check_in",
      {
        p_entry_point_id: qr.entryPointId,
        p_security_version: qr.securityVersion,
        p_idempotency_key: input.idempotencyKey,
        p_confirm_unscheduled: input.confirmUnscheduled,
      },
    );
    if (error) throw mapAttendanceCommandError(error);
    if (!sessionId) throw new ApiProblem("INTERNAL_ERROR", 500);
    return successResponse(
      await getAttendanceSession(supabase, sessionId),
      requestId,
      201,
    );
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
