import type {
  ApiErrorCode,
  ApiFailure,
  ApiSuccess,
} from "@workforce/contracts";
import { NextResponse } from "next/server";

import { ApiProblem } from "./problem";

const privateResponseHeaders = {
  "cache-control": "private, no-store",
  pragma: "no-cache",
};

export function successResponse<T>(data: T, requestId: string, status = 200) {
  const body: ApiSuccess<T> = {
    data,
    meta: { requestId },
  };

  return NextResponse.json(body, {
    status,
    headers: {
      ...privateResponseHeaders,
      "x-request-id": requestId,
    },
  });
}

export function failureResponse(
  code: ApiErrorCode,
  status: number,
  requestId: string,
  details?: Record<string, unknown>,
) {
  const body: ApiFailure = {
    error: {
      code,
      ...(details ? { details } : {}),
    },
    meta: { requestId },
  };

  return NextResponse.json(body, {
    status,
    headers: {
      ...privateResponseHeaders,
      "x-request-id": requestId,
    },
  });
}

export function handleRouteError(error: unknown, requestId: string) {
  if (error instanceof ApiProblem) {
    return failureResponse(error.code, error.status, requestId, error.details);
  }

  console.error("Unhandled API error", {
    requestId,
    errorName: error instanceof Error ? error.name : "UnknownError",
  });

  return failureResponse("INTERNAL_ERROR", 500, requestId);
}
