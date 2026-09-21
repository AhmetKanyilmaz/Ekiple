import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { getCurrentAttendance } from "@/lib/attendance/service";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const { supabase } = await loadAuthorizationRequest(request);
    return successResponse(await getCurrentAttendance(supabase), requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
