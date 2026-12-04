import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env/runtime-config", () => ({
  getServerSupabaseConfig: () => ({
    appUrl: "https://demo.example.com",
    internalUrl: "https://demo-api.example.com",
    publicUrl: "https://demo-api.example.com",
    publishableKey: "sb_publishable_test",
    secretKey: "sb_secret_server_test",
  }),
}));

import { createAdminClient } from "./admin";

beforeEach(() => {
  vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_server_test");
  vi.stubEnv("APP_URL", "https://demo.example.com");
  vi.stubEnv("QR_SIGNING_SECRET", "q".repeat(32));
  vi.stubEnv("DEMO_OWNER_USER_ID", "d3000000-0000-4000-8000-000000001001");
  vi.stubEnv("SUPABASE_SERVER_URL", "https://abcdefghijklmnopqrst.supabase.co");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("admin client routing", () => {
  it.each([
    [
      "true",
      "https://abcdefghijklmnopqrst.supabase.co/rest/v1/employees?select=id",
    ],
    ["false", "https://demo-api.example.com/rest/v1/employees?select=id"],
  ])(
    "routes admin calls correctly when DEMO_MODE=%s",
    async (mode, expectedUrl) => {
      vi.stubEnv("DEMO_MODE", mode);
      const requests: { url: string; headers: Headers }[] = [];
      vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
        requests.push({ url: String(url), headers: new Headers(init.headers) });
        return Response.json([]);
      });
      const result = await createAdminClient().from("employees").select("id");
      expect(result.error).toBeNull();
      expect(requests[0].url).toBe(expectedUrl);
      expect(requests[0].headers.get("apikey")).toBe("sb_secret_server_test");
    },
  );
});
