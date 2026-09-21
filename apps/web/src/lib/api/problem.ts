import type { ApiErrorCode } from "@workforce/contracts";

export class ApiProblem extends Error {
  constructor(
    readonly code: ApiErrorCode,
    readonly status: number,
    readonly details?: Record<string, unknown>,
  ) {
    super(code);
    this.name = "ApiProblem";
  }
}
