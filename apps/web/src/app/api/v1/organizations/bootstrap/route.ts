import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError } from "@/lib/api/response";
import { assertDemoOperationAllowed } from "@/lib/demo/policy";

export async function POST(request: Request) {
  const requestId = resolveRequestId(request.headers);

  try {
    assertDemoOperationAllowed("organization.bootstrap");
    throw new ApiProblem("REGISTRATION_DISABLED", 403);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
