import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { authenticateInternalJob } from "@/lib/jobs/authenticate-internal-job";
import { deliverPendingPushNotifications } from "@/lib/notification/push-delivery";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    authenticateInternalJob(request);
    return successResponse(
      await deliverPendingPushNotifications(createAdminClient()),
      requestId,
    );
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
