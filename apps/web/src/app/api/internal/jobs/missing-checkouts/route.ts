import { timingSafeEqual } from "node:crypto";

import { resolveRequestId } from "@/lib/api/request-id";
import { failureResponse, successResponse } from "@/lib/api/response";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const requestId = resolveRequestId(request.headers);
  const configuredSecret = process.env.INTERNAL_JOB_SECRET;
  const suppliedSecret = request.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "");

  if (
    !configuredSecret ||
    !suppliedSecret ||
    !secretsMatch(configuredSecret, suppliedSecret)
  ) {
    return failureResponse("AUTH_INVALID", 401, requestId);
  }

  const { data, error } = await createAdminClient().rpc(
    "detect_potential_missing_checkouts",
  );
  if (error) return failureResponse("INTERNAL_ERROR", 500, requestId);

  return successResponse({ flaggedSessionCount: data }, requestId);
}

function secretsMatch(expected: string, supplied: string) {
  const expectedBytes = Buffer.from(expected);
  const suppliedBytes = Buffer.from(supplied);
  return (
    expectedBytes.length === suppliedBytes.length &&
    timingSafeEqual(expectedBytes, suppliedBytes)
  );
}
