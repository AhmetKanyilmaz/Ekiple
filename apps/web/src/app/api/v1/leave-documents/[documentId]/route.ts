import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { createAdminClient } from "@/lib/supabase/admin";
import { publicStorageUrl } from "@/lib/supabase/storage-url";

export async function GET(
  request: Request,
  { params }: RouteContext<"/api/v1/leave-documents/[documentId]">,
) {
  const requestId = resolveRequestId(request.headers);
  try {
    const routeParams = await params;
    const { supabase } = await loadAuthorizationRequest(request);
    const result = await supabase
      .from("leave_request_documents")
      .select("storage_path")
      .eq("id", routeParams.documentId)
      .maybeSingle();
    if (result.error) throw new ApiProblem("INTERNAL_ERROR", 500);
    if (!result.data) throw new ApiProblem("NOT_FOUND", 404);

    const signed = await createAdminClient()
      .storage.from("leave-documents")
      .createSignedUrl(result.data.storage_path, 60, { download: true });
    if (signed.error) throw new ApiProblem("INTERNAL_ERROR", 500);
    return successResponse(
      { url: publicStorageUrl(signed.data.signedUrl) },
      requestId,
    );
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
