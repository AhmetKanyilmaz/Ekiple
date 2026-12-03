import { describe, expect, it } from "vitest";

import { classifySessionOutcome } from "./service";

describe("classifySessionOutcome", () => {
  it("exposes potential missing checkouts through the missing-checkout report filter", () => {
    expect(
      classifySessionOutcome({
        state: "WORKING",
        potential_missing_checkout: true,
      }),
    ).toBe("MISSING_CHECKOUT");
    expect(
      classifySessionOutcome({
        state: "CHECKED_OUT",
        potential_missing_checkout: false,
      }),
    ).toBe("ATTENDED");
  });
});
