import { describe, expect, it } from "vitest";

import { mapWorkforceCommandError } from "./employee";

describe("mapWorkforceCommandError", () => {
  it("maps attendance-linked shift cancellation to a conflict", () => {
    const problem = mapWorkforceCommandError({
      code: "23514",
      message: "shift with attendance cannot be cancelled",
    });

    expect(problem).toMatchObject({ code: "CONFLICT", status: 409 });
  });

  it("keeps generic check violations as invalid requests", () => {
    const problem = mapWorkforceCommandError({
      code: "23514",
      message: "employee must be active",
    });

    expect(problem).toMatchObject({ code: "INVALID_REQUEST", status: 400 });
  });
});
