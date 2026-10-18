import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { authenticateInternalJob } from "@/lib/jobs/authenticate-internal-job";
import { runDocumentExpiryDetection } from "@/lib/jobs/document-expiry";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    authenticateInternalJob(request);
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Istanbul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    return successResponse(
      await runDocumentExpiryDetection(createAdminClient(), today),
      requestId,
    );
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
