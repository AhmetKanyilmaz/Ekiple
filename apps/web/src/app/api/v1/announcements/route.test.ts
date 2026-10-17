import { beforeEach, describe, expect, it, vi } from "vitest";

const { enforceRateLimit, loadAuthorizationRequest, publishAnnouncement } =
  vi.hoisted(() => ({
    enforceRateLimit: vi.fn(),
    loadAuthorizationRequest: vi.fn(),
    publishAnnouncement: vi.fn(),
  }));

vi.mock("@/lib/auth/authorization-context", () => ({
  loadAuthorizationRequest,
}));
vi.mock("@/lib/qr/rate-limit", () => ({ enforceRateLimit }));
vi.mock("@/lib/announcement/service", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("@/lib/announcement/service")>();
  return { ...original, publishAnnouncement };
});

import { POST } from "./route";

describe("announcement publication route", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rate limits publication per authenticated user before fan-out", async () => {
    const supabase = {};
    loadAuthorizationRequest.mockResolvedValue({
      supabase,
      user: { id: "user-123" },
      authorizationContext: { membership: { role: "OWNER" } },
    });
    publishAnnouncement.mockResolvedValue(
      "a1700000-0000-4000-8000-000000000001",
    );

    const response = await POST(
      new Request("http://localhost/api/v1/announcements", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: "Duyuru",
          body: "Tüm çalışanlar için duyuru.",
          targetType: "ORGANIZATION",
          branchIds: [],
          expiresAt: null,
        }),
      }),
    );

    expect(response.status).toBe(201);
    expect(enforceRateLimit).toHaveBeenCalledWith(
      supabase,
      "announcement-publish:user-123",
      5,
      60,
    );
  });
});
