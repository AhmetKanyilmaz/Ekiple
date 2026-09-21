import { reviewCorrectionRequestSchema } from "@workforce/contracts";

import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { mapCorrectionError } from "@/lib/correction/service";

export async function PATCH(
  request: Request,
  { params }: RouteContext<"/api/v1/corrections/[requestId]">,
) {
  const requestId = resolveRequestId(request.headers);
  try {
    const input = await parseJsonBody(request, reviewCorrectionRequestSchema);
    const routeParams = await params;
    const { supabase } = await loadAuthorizationRequest(request);
    const { error } = await supabase.rpc("review_correction_request", {
      p_request_id: routeParams.requestId,
      p_decision: input.decision,
      p_review_comment: input.reviewComment as string,
      p_self_correction_reason: input.selfCorrectionReason as string,
    });
    if (error) throw mapCorrectionError(error);
    return successResponse(
      { id: routeParams.requestId, status: input.decision },
      requestId,
    );
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
