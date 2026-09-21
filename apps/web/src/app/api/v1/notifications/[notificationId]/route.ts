import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";

export async function PATCH(
  request: Request,
  { params }: RouteContext<"/api/v1/notifications/[notificationId]">,
) {
  const requestId = resolveRequestId(request.headers);
  try {
    const routeParams = await params;
    const { supabase } = await loadAuthorizationRequest(request);
    const { error } = await supabase.rpc("mark_notification_read", {
      p_notification_id: routeParams.notificationId,
    });
    if (error) throw error;
    return successResponse(
      { id: routeParams.notificationId, read: true },
      requestId,
    );
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
