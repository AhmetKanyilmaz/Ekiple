import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { authenticateInternalJob } from "@/lib/jobs/authenticate-internal-job";
import { runShiftMonitor } from "@/lib/jobs/shift-monitor";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    authenticateInternalJob(request);
    return successResponse(
      await runShiftMonitor(createAdminClient()),
      requestId,
    );
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
