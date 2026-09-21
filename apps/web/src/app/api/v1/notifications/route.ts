import type { Notification } from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const { supabase } = await loadAuthorizationRequest(request);
    const { data, error } = await supabase
      .from("notifications")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new ApiProblem("INTERNAL_ERROR", 500);
    const notifications: Notification[] = data.map((item) => ({
      id: item.id,
      notificationType: item.notification_type,
      title: item.title,
      body: item.body,
      payload: item.payload as Record<string, unknown>,
      readAt: item.read_at,
      createdAt: item.created_at,
    }));
    return successResponse(notifications, requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
