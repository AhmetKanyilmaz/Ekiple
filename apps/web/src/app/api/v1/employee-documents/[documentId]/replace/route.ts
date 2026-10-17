import {
  documentIdSchema,
  replaceEmployeeDocumentFieldsSchema,
} from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import {
  normalizeDocumentDisplayName,
  validateDocumentFile,
} from "@/lib/document/file-validation";
import { replaceEmployeeDocument } from "@/lib/document/service";
import { enforceRateLimit } from "@/lib/qr/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(
  request: Request,
  { params }: RouteContext<"/api/v1/employee-documents/[documentId]/replace">,
) {
  const requestId = resolveRequestId(request.headers);
  try {
    const documentId = documentIdSchema.safeParse((await params).documentId);
    if (!documentId.success) throw new ApiProblem("INVALID_REQUEST", 400);
    const { supabase, user, authorizationContext } =
      await loadAuthorizationRequest(request);
    if (authorizationContext.membership.role === "EMPLOYEE") {
      throw new ApiProblem("FORBIDDEN", 403);
    }
    await enforceRateLimit(supabase, `employee-document:${user.id}`, 10, 60);
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new ApiProblem("INVALID_REQUEST", 400);
    const fields = replaceEmployeeDocumentFieldsSchema.safeParse({
      displayName: form.get("displayName") || file.name,
      issuedOn: form.get("issuedOn") || "",
      expiresOn: form.get("expiresOn") || "",
    });
    if (!fields.success) throw new ApiProblem("INVALID_REQUEST", 400);
    const content = new Uint8Array(await file.arrayBuffer());
    const validated = validateDocumentFile(content, file.type, file.name);
    const admin = createAdminClient();
    const id = await replaceEmployeeDocument({
      supabase,
      database: admin,
      storage: admin,
      actorUserId: user.id,
      currentDocumentId: documentId.data,
      displayName: normalizeDocumentDisplayName(fields.data.displayName),
      mimeType: validated.mimeType,
      content,
      issuedOn: fields.data.issuedOn,
      expiresOn: fields.data.expiresOn,
    });
    return successResponse({ id }, requestId, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
