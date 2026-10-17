import {
  announcementListQuerySchema,
  createAnnouncementSchema,
} from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import {
  assertAnnouncementPublisher,
  listAnnouncements,
  publishAnnouncement,
} from "@/lib/announcement/service";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { enforceRateLimit } from "@/lib/qr/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const query = announcementListQuerySchema.safeParse({
      history: new URL(request.url).searchParams.get("history") ?? undefined,
    });
    if (!query.success) throw new ApiProblem("INVALID_REQUEST", 400);
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    const announcements = await listAnnouncements(
      supabase,
      authorizationContext.membership.role,
      query.data,
    );
    return successResponse(announcements, requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const input = await parseJsonBody(request, createAnnouncementSchema);
    const { supabase, user, authorizationContext } =
      await loadAuthorizationRequest(request);
    assertAnnouncementPublisher(authorizationContext.membership.role, input);
    await enforceRateLimit(supabase, `announcement-publish:${user.id}`, 5, 60);
    const id = await publishAnnouncement(supabase, input);
    return successResponse({ id }, requestId, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
