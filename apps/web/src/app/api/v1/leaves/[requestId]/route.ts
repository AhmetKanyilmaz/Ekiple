import { updateLeaveRequestSchema } from "@workforce/contracts";

import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { mapLeaveError } from "@/lib/leave/service";

export async function PATCH(
  request: Request,
  { params }: RouteContext<"/api/v1/leaves/[requestId]">,
) {
  const requestId = resolveRequestId(request.headers);
  try {
    const input = await parseJsonBody(request, updateLeaveRequestSchema);
    const routeParams = await params;
    const { supabase } = await loadAuthorizationRequest(request);
    const result =
      input.action === "REVIEW"
        ? await supabase.rpc("review_leave_request", {
            p_request_id: routeParams.requestId,
            p_decision: input.decision,
            p_review_comment: input.reviewComment as string,
            p_self_review_reason: input.selfReviewReason as string,
          })
        : await supabase.rpc("cancel_leave_request", {
            p_request_id: routeParams.requestId,
            p_reason: input.reason,
          });
    if (result.error) throw mapLeaveError(result.error);
    return successResponse({ id: routeParams.requestId }, requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
