import { z } from "zod";

const requestIdSchema = z.string().uuid();

export function resolveRequestId(headers: Headers): string {
  const suppliedRequestId = headers.get("x-request-id");
  const parsedRequestId = requestIdSchema.safeParse(suppliedRequestId);

  return parsedRequestId.success ? parsedRequestId.data : crypto.randomUUID();
}
