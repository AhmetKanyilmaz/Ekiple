import { timingSafeEqual } from "node:crypto";

import { ApiProblem } from "../api/problem";

export function authenticateInternalJob(request: Request): void {
  const configuredSecret = process.env.INTERNAL_JOB_SECRET;
  const suppliedSecret = request.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "");

  if (
    !configuredSecret ||
    !suppliedSecret ||
    !secretsMatch(configuredSecret, suppliedSecret)
  ) {
    throw new ApiProblem("AUTH_INVALID", 401);
  }
}

function secretsMatch(expected: string, supplied: string) {
  const expectedBytes = Buffer.from(expected);
  const suppliedBytes = Buffer.from(supplied);
  return (
    expectedBytes.length === suppliedBytes.length &&
    timingSafeEqual(expectedBytes, suppliedBytes)
  );
}
