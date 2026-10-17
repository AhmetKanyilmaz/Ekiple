import {
  announcementIdSchema,
  withdrawAnnouncementSchema,
} from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { withdrawAnnouncement } from "@/lib/announcement/service";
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
    const input = await parseJsonBody(request, withdrawAnnouncementSchema);
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    requireRole(authorizationContext.membership.role, ["OWNER"]);
    await withdrawAnnouncement(supabase, parsedId.data, input.reason);
    return successResponse({ id: parsedId.data }, requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
