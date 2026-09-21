import { describe, expect, it } from "vitest";

import { createBranchSchema, updateBranchSchema } from "./workforce";

describe("branch contracts", () => {
  it("normalizes optional empty text fields", () => {
    expect(
      createBranchSchema.parse({
        name: "  Merkez Şube  ",
        address: " ",
        description: null,
      }),
    ).toEqual({
      name: "Merkez Şube",
      address: null,
      description: null,
    });
  });

  it("rejects client-supplied tenant scope", () => {
    expect(
      createBranchSchema.safeParse({
        name: "Merkez Şube",
        organizationId: "00000000-0000-4000-8000-000000000001",
      }).success,
    ).toBe(false);
  });

  it("rejects empty updates", () => {
    expect(updateBranchSchema.safeParse({}).success).toBe(false);
  });
});
