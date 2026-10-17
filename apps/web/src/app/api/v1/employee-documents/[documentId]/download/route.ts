import { documentIdSchema } from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { createDocumentDownload } from "@/lib/document/service";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(
  request: Request,
  { params }: RouteContext<"/api/v1/employee-documents/[documentId]/download">,
) {
  const requestId = resolveRequestId(request.headers);
  try {
    const parsed = documentIdSchema.safeParse((await params).documentId);
    if (!parsed.success) throw new ApiProblem("INVALID_REQUEST", 400);
    const { supabase } = await loadAuthorizationRequest(request);
    return successResponse(
      await createDocumentDownload(supabase, createAdminClient(), parsed.data),
      requestId,
    );
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
