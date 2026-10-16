import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { authenticateInternalJob } from "@/lib/jobs/authenticate-internal-job";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    authenticateInternalJob(request);
    const { data, error } = await createAdminClient().rpc(
      "detect_potential_missing_checkouts",
    );
    if (error) throw error;
    return successResponse({ flaggedSessionCount: data }, requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
