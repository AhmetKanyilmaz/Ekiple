import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { GET } from "./route";

afterEach(() => vi.unstubAllEnvs());

describe("installation runtime config endpoint", () => {
  it("returns only the browser-safe runtime config and disables caching", async () => {
    vi.stubEnv("APP_URL", "https://cafe.example.com");
    vi.stubEnv("SUPABASE_INTERNAL_URL", "http://supabase:8000");
    vi.stubEnv("SUPABASE_PUBLIC_URL", "https://api.cafe.example.com");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_public");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_private");

    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    const body = await response.json();
    expect(body).toEqual({
      apiOrigin: "https://cafe.example.com",
      supabaseOrigin: "https://api.cafe.example.com",
      publishableKey: "sb_publishable_public",
      version: 1,
    });
    expect(JSON.stringify(body)).not.toContain("sb_secret_private");
  });
});
