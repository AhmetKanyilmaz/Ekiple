import { randomUUID } from "node:crypto";
import { extname } from "node:path";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { mapLeaveError } from "@/lib/leave/service";
import { createAdminClient } from "@/lib/supabase/admin";

const allowedTypes = new Set(["application/pdf", "image/jpeg", "image/png"]);
const maxSize = 5 * 1024 * 1024;

export async function POST(
  request: Request,
  { params }: RouteContext<"/api/v1/leaves/[requestId]/documents">,
) {
  const requestId = resolveRequestId(request.headers);
  let uploadedPath: string | null = null;
  try {
    const routeParams = await params;
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    const leave = await supabase
      .from("leave_requests")
      .select("id, organization_id")
      .eq("id", routeParams.requestId)
      .maybeSingle();
    if (leave.error) throw new ApiProblem("INTERNAL_ERROR", 500);
    if (!leave.data) throw new ApiProblem("NOT_FOUND", 404);

    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new ApiProblem("INVALID_REQUEST", 400);
    if (!allowedTypes.has(file.type) || file.size < 1 || file.size > maxSize)
      throw new ApiProblem("INVALID_REQUEST", 400);

    const safeExtension = extensionFor(file.type, extname(file.name));
    uploadedPath = `${authorizationContext.organization.id}/${leave.data.id}/${randomUUID()}${safeExtension}`;
    const admin = createAdminClient();
    const upload = await admin.storage
      .from("leave-documents")
      .upload(uploadedPath, await file.arrayBuffer(), {
        contentType: file.type,
        upsert: false,
      });
    if (upload.error) throw new ApiProblem("INTERNAL_ERROR", 500);

    const registered = await supabase.rpc("register_leave_document", {
      p_leave_request_id: leave.data.id,
      p_storage_path: uploadedPath,
      p_file_name: file.name,
      p_mime_type: file.type,
      p_size_bytes: file.size,
    });
    if (registered.error) {
      await admin.storage.from("leave-documents").remove([uploadedPath]);
      uploadedPath = null;
      throw mapLeaveError(registered.error);
    }
    return successResponse({ id: registered.data }, requestId, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

function extensionFor(mimeType: string, supplied: string) {
  if (mimeType === "application/pdf") return ".pdf";
  if (mimeType === "image/png") return ".png";
  return [".jpg", ".jpeg"].includes(supplied.toLowerCase())
    ? supplied.toLowerCase()
    : ".jpg";
}
