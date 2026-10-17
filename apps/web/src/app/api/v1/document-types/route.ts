import { createDocumentTypeSchema } from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { mapDocumentError } from "@/lib/document/service";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const { supabase } = await loadAuthorizationRequest(request);
    const { data, error } = await supabase
      .from("document_types")
      .select("id, name, requires_expiry, reminder_days")
      .order("name");
    if (error) throw mapDocumentError(error);
    return successResponse(
      data.map((row) => ({
        id: row.id,
        name: row.name,
        requiresExpiry: row.requires_expiry,
        reminderDays: row.reminder_days,
      })),
      requestId,
    );
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const input = await parseJsonBody(request, createDocumentTypeSchema);
    const { user, authorizationContext } =
      await loadAuthorizationRequest(request);
    if (authorizationContext.membership.role !== "OWNER") {
      throw new ApiProblem("FORBIDDEN", 403);
    }
    const { data, error } = await createAdminClient().rpc(
      "create_document_type",
      {
        p_actor_user_id: user.id,
        p_name: input.name,
        p_requires_expiry: input.requiresExpiry,
        p_reminder_days: input.reminderDays,
      },
    );
    if (error) throw mapDocumentError(error);
    return successResponse({ id: data }, requestId, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
