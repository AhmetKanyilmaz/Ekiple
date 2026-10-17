import { beforeEach, describe, expect, it, vi } from "vitest";

const { loadAuthorizationRequest, uploadEmployeeDocument } = vi.hoisted(() => ({
  loadAuthorizationRequest: vi.fn(),
  uploadEmployeeDocument: vi.fn(),
}));

vi.mock("@/lib/auth/authorization-context", () => ({
  loadAuthorizationRequest,
}));
vi.mock("@/lib/document/service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/document/service")>()),
  uploadEmployeeDocument,
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/qr/rate-limit", () => ({ enforceRateLimit: vi.fn() }));

import { POST } from "./route";

const employeeId = "d1500000-0000-4000-8000-000000000001";

describe("employee document upload route", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects employee uploads before accepting file content", async () => {
    loadAuthorizationRequest.mockResolvedValue({
      supabase: {},
      user: { id: "user-1" },
      authorizationContext: {
        membership: { role: "EMPLOYEE" },
        organization: { id: "org-1" },
      },
    });

    const response = await POST(
      new Request("http://localhost/api", { method: "POST" }),
      { params: Promise.resolve({ employeeId }) },
    );

    expect(response.status).toBe(403);
    expect(uploadEmployeeDocument).not.toHaveBeenCalled();
  });
});
