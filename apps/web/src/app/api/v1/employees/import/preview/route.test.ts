import { beforeEach, describe, expect, it, vi } from "vitest";

const { loadAuthorizationRequest } = vi.hoisted(() => ({
  loadAuthorizationRequest: vi.fn(),
}));

vi.mock("@/lib/auth/authorization-context", () => ({
  loadAuthorizationRequest,
}));

import { POST } from "./route";

const authorizationContext = (role: "OWNER" | "MANAGER" | "EMPLOYEE") => ({
  membership: { role },
});

describe("employee import preview route", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects employees before reading an upload", async () => {
    loadAuthorizationRequest.mockResolvedValue({
      supabase: {},
      authorizationContext: authorizationContext("EMPLOYEE"),
    });
    const response = await POST(
      new Request("http://localhost/api", { method: "POST" }),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "FORBIDDEN" },
    });
  });

  it("returns a stable error when the multipart file is missing", async () => {
    loadAuthorizationRequest.mockResolvedValue({
      supabase: {},
      authorizationContext: authorizationContext("OWNER"),
    });
    const response = await POST(
      new Request("http://localhost/api", {
        method: "POST",
        body: new FormData(),
      }),
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      error: {
        code: "INVALID_REQUEST",
        details: { reason: "FILE_REQUIRED" },
      },
    });
  });

  it("does not expose parser exceptions for malformed multipart requests", async () => {
    loadAuthorizationRequest.mockResolvedValue({
      supabase: {},
      authorizationContext: authorizationContext("OWNER"),
    });
    const response = await POST(
      new Request("http://localhost/api", {
        method: "POST",
        headers: { "content-type": "multipart/form-data; boundary=missing" },
        body: "not-a-valid-body",
      }),
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      error: {
        code: "INVALID_REQUEST",
        details: { reason: "INVALID_MULTIPART" },
      },
    });
  });
});
