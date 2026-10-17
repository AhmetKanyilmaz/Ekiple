import { createAnnouncementSchema } from "@workforce/contracts";

import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import {
  assertAnnouncementPublisher,
  listAnnouncements,
  publishAnnouncement,
} from "@/lib/announcement/service";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    const announcements = await listAnnouncements(
      supabase,
      authorizationContext.membership.role,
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
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    assertAnnouncementPublisher(authorizationContext.membership.role, input);
    const id = await publishAnnouncement(supabase, input);
    return successResponse({ id }, requestId, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
