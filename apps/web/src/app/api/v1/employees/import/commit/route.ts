import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { requireRole } from "@/lib/auth/role";
import {
  commitEmployeeImport,
  extractEmployeeImportFile,
  parseEmployeeImportFormData,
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
    const contentHash = formData.get("contentHash");
    if (typeof contentHash !== "string") {
      throw new ApiProblem("INVALID_REQUEST", 400, {
        reason: "HASH_REQUIRED",
      });
    }
    const committed = await commitEmployeeImport(
      supabase,
      file,
      authorizationContext.membership.role,
      contentHash,
    );
    return successResponse(committed, requestId, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
