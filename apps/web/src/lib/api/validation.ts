import type { z } from "zod";

import { ApiProblem } from "./problem";

const maximumJsonBodyBytes = 1_000_000;

export async function parseJsonBody<Schema extends z.ZodType>(
  request: Request,
  schema: Schema,
): Promise<z.infer<Schema>> {
  const contentLength = Number(request.headers.get("content-length") ?? 0);

  if (Number.isFinite(contentLength) && contentLength > maximumJsonBodyBytes) {
    throw new ApiProblem("INVALID_REQUEST", 413);
  }

  let input: unknown;

  try {
    input = await request.json();
  } catch {
    throw new ApiProblem("INVALID_REQUEST", 400);
  }

  const result = schema.safeParse(input);

  if (!result.success) {
    const fields = Array.from(
      new Set(
        result.error.issues
          .map((issue) => issue.path.join("."))
          .filter(Boolean),
      ),
    );

    throw new ApiProblem("INVALID_REQUEST", 400, { fields });
  }

  return result.data;
}
