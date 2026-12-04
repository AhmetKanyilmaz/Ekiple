import { afterEach, describe, expect, it, vi } from "vitest";

const { createClient } = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient }));

import RegisterPage from "./page";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("registration page access", () => {
  const props = {
    params: Promise.resolve({}),
    searchParams: Promise.resolve({}),
  };
  it("returns not found in demo mode before loading an Auth session", async () => {
    vi.stubEnv("DEMO_MODE", "true");
    vi.stubEnv("DEMO_OWNER_USER_ID", "d3000000-0000-4000-8000-000000001001");
    await expect(RegisterPage(props)).rejects.toThrow(
      "NEXT_HTTP_ERROR_FALLBACK;404",
    );
    expect(createClient).not.toHaveBeenCalled();
  });
  it("preserves the normal authenticated registration redirect", async () => {
    vi.stubEnv("DEMO_MODE", "false");
    createClient.mockResolvedValue({
      auth: { getUser: async () => ({ data: { user: { id: "user" } } }) },
    });
    await expect(RegisterPage(props)).rejects.toMatchObject({
      digest: expect.stringContaining("/onboarding"),
    });
  });
});
