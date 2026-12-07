import { documentIdSchema } from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { createDocumentDownload } from "@/lib/document/service";
import { createAdminClient } from "@/lib/supabase/admin";
import { publicStorageUrl } from "@/lib/supabase/storage-url";

export async function GET(
  request: Request,
  { params }: RouteContext<"/api/v1/employee-documents/[documentId]/download">,
) {
  const requestId = resolveRequestId(request.headers);
  try {
    const parsed = documentIdSchema.safeParse((await params).documentId);
    if (!parsed.success) throw new ApiProblem("INVALID_REQUEST", 400);
    const { supabase } = await loadAuthorizationRequest(request);
    const download = await createDocumentDownload(
      supabase,
      createAdminClient(),
      parsed.data,
      new URL(request.url).searchParams.get("view") === "1",
    );
    return successResponse(
      { ...download, url: publicStorageUrl(download.url) },
      requestId,
    );
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
