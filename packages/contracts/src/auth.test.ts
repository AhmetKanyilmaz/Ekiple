import { describe, expect, it } from "vitest";

import { authorizationContextSchema } from "./auth";

describe("authorizationContextSchema", () => {
  it("accepts an active tenant context", () => {
    const result = authorizationContextSchema.safeParse({
      user: {
        id: "10000000-0000-4000-8000-000000000001",
        email: "owner@demo.local",
      },
      profile: { displayName: "Demo İşletme Sahibi" },
      membership: {
        id: "30000000-0000-4000-8000-000000000001",
        role: "OWNER",
        status: "ACTIVE",
      },
      organization: {
        id: "20000000-0000-4000-8000-000000000001",
        name: "Demo İşletme",
        timezone: "Europe/Istanbul",
        settings: { weekStartsOn: 1 },
      },
    });

    expect(result.success).toBe(true);
  });

  it("rejects an inactive tenant context", () => {
    const result = authorizationContextSchema.safeParse({
      user: {
        id: "10000000-0000-4000-8000-000000000001",
        email: "owner@demo.local",
      },
      profile: { displayName: null },
      membership: {
        id: "30000000-0000-4000-8000-000000000001",
        role: "OWNER",
        status: "INACTIVE",
      },
      organization: {
        id: "20000000-0000-4000-8000-000000000001",
        name: "Demo İşletme",
        timezone: "Europe/Istanbul",
        settings: {},
      },
    });

    expect(result.success).toBe(false);
  });
});
