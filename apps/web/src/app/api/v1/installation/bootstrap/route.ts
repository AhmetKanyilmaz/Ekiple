import { installationBootstrapSchema } from "@workforce/contracts";

import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { completeInstallationBootstrap } from "@/lib/installation/bootstrap";

export async function POST(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const input = await parseJsonBody(request, installationBootstrapSchema);
    const result = await completeInstallationBootstrap(
      input,
      undefined,
      "initial",
    );
    return successResponse(result, requestId, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
