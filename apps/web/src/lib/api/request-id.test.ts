import { describe, expect, it } from "vitest";

import { resolveRequestId } from "./request-id";

describe("resolveRequestId", () => {
  it("keeps a valid incoming correlation id", () => {
    const requestId = "30000000-0000-4000-8000-000000000001";
    const headers = new Headers({ "x-request-id": requestId });

    expect(resolveRequestId(headers)).toBe(requestId);
  });

  it("replaces invalid input with a UUID", () => {
    const headers = new Headers({ "x-request-id": "not-a-uuid" });

    expect(resolveRequestId(headers)).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });
});
