import { createQrEntryPointSchema } from "@workforce/contracts";

import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { requireRole } from "@/lib/auth/role";
import { listQrEntryPoints } from "@/lib/qr/list";
import { mapWorkforceCommandError } from "@/lib/workforce/employee";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    requireRole(authorizationContext.membership.role, ["OWNER", "MANAGER"]);
    return successResponse(await listQrEntryPoints(supabase), requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const input = await parseJsonBody(request, createQrEntryPointSchema);
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    requireRole(authorizationContext.membership.role, ["OWNER", "MANAGER"]);
    const { data, error } = await supabase.rpc("create_qr_entry_point", {
      p_branch_id: input.branchId,
      p_name: input.name,
    });
    if (error) throw mapWorkforceCommandError(error);
    return successResponse({ id: data }, requestId, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
