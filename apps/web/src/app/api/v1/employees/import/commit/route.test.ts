import { beforeEach, describe, expect, it, vi } from "vitest";

const { loadAuthorizationRequest } = vi.hoisted(() => ({
  loadAuthorizationRequest: vi.fn(),
}));

vi.mock("@/lib/auth/authorization-context", () => ({
  loadAuthorizationRequest,
}));

import { POST } from "./route";

describe("employee import commit route", () => {
  beforeEach(() => vi.clearAllMocks());

  it("requires the server-issued preview content hash", async () => {
    loadAuthorizationRequest.mockResolvedValue({
      supabase: {},
      authorizationContext: { membership: { role: "OWNER" } },
    });
    const formData = new FormData();
    formData.set(
      "file",
      new File(["employee_number"], "calisanlar.csv", { type: "text/csv" }),
    );
    const response = await POST(
      new Request("http://localhost/api", { method: "POST", body: formData }),
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      error: {
        code: "INVALID_REQUEST",
        details: { reason: "HASH_REQUIRED" },
      },
    });
  });
});
