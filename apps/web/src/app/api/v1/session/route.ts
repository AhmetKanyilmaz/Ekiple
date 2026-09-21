import { handleRouteError, successResponse } from "@/lib/api/response";
import { resolveRequestId } from "@/lib/api/request-id";
import { loadAuthorizationContext } from "@/lib/auth/authorization-context";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = resolveRequestId(request.headers);

  try {
    const authorizationContext = await loadAuthorizationContext(request);

    return successResponse(authorizationContext, requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
