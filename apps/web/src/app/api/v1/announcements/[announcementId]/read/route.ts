import { announcementIdSchema } from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { markAnnouncementRead } from "@/lib/announcement/service";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { requireRole } from "@/lib/auth/role";

export const dynamic = "force-dynamic";

export async function POST(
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
    requireRole(authorizationContext.membership.role, ["EMPLOYEE"]);
    const readAt = await markAnnouncementRead(supabase, parsedId.data);
    return successResponse({ id: parsedId.data, readAt }, requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
