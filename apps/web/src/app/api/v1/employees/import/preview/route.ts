import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { requireRole } from "@/lib/auth/role";
import {
  extractEmployeeImportFile,
  parseEmployeeImportFormData,
  previewEmployeeImport,
} from "@/lib/workforce/employee-import";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    requireRole(authorizationContext.membership.role, ["OWNER", "MANAGER"]);
    const formData = await parseEmployeeImportFormData(request);
    const file = extractEmployeeImportFile(formData);
    const preview = await previewEmployeeImport(
      supabase,
      file,
      authorizationContext.membership.role,
    );
    return successResponse(preview, requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
