import { closeTimesheetPeriodSchema } from "@workforce/contracts";

import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { closeTimesheetPeriod } from "@/lib/timesheet/service";

export async function POST(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const input = await parseJsonBody(request, closeTimesheetPeriodSchema);
    const { supabase } = await loadAuthorizationRequest(request);
    const id = await closeTimesheetPeriod(supabase, input);
    return successResponse({ id }, requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
