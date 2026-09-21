import { describe, expect, it } from "vitest";

describe("contracts package", () => {
  it("loads its public module", async () => {
    const publicModule = await import("./index");

    expect(publicModule).toBeDefined();
  });
});
