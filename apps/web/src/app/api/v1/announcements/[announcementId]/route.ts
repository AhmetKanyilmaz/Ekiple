import { announcementIdSchema } from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { getAnnouncement } from "@/lib/announcement/service";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ announcementId: string }> },
) {
  const requestId = resolveRequestId(request.headers);
  try {
    const parsedId = announcementIdSchema.safeParse(
      (await context.params).announcementId,
    );
    if (!parsedId.success) throw new ApiProblem("INVALID_REQUEST", 400);
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    return successResponse(
      await getAnnouncement(
        supabase,
        parsedId.data,
        authorizationContext.membership.role,
      ),
      requestId,
    );
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
