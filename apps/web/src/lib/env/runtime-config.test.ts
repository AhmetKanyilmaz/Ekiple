import { describe, expect, it } from "vitest";

import {
  parseBrowserSupabaseConfig,
  parseServerSupabaseConfig,
} from "./runtime-config";

describe("installation runtime configuration", () => {
  it("keeps server-only credentials out of the browser config", () => {
    const config = parseBrowserSupabaseConfig({
      apiOrigin: "https://cafe.example.com",
      supabaseOrigin: "https://api.cafe.example.com",
      publishableKey: "sb_publishable_public",
      version: 1,
      secretKey: "must-not-escape",
      internalUrl: "http://database:54321",
    });

    expect(config).toEqual({
      apiOrigin: "https://cafe.example.com",
      supabaseOrigin: "https://api.cafe.example.com",
      publishableKey: "sb_publishable_public",
      version: 1,
    });
    expect(JSON.stringify(config)).not.toContain("must-not-escape");
    expect(config).not.toHaveProperty("internalUrl");
    expect(config).not.toHaveProperty("secretKey");
  });

  it("requires valid runtime URLs and a non-empty public key", () => {
    expect(() =>
      parseBrowserSupabaseConfig({
        apiOrigin: "not a URL",
        supabaseOrigin: "https://api.example.com",
        publishableKey: "public",
        version: 1,
      }),
    ).toThrow();
    expect(() =>
      parseBrowserSupabaseConfig({
        apiOrigin: "https://app.example.com",
        supabaseOrigin: "https://api.example.com",
        publishableKey: "",
        version: 1,
      }),
    ).toThrow();
  });

  it("resolves distinct installations per call without module-level caching", () => {
    const first = parseServerSupabaseConfig({
      APP_URL: "https://first.example.com",
      SUPABASE_INTERNAL_URL: "http://supabase-a:8000",
      SUPABASE_PUBLIC_URL: "https://api.first.example.com",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_a",
      SUPABASE_SECRET_KEY: "sb_secret_a",
    });
    const second = parseServerSupabaseConfig({
      APP_URL: "https://second.example.com",
      SUPABASE_INTERNAL_URL: "http://supabase-b:8000",
      SUPABASE_PUBLIC_URL: "https://api.second.example.com",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_b",
      SUPABASE_SECRET_KEY: "sb_secret_b",
    });

    expect(first.internalUrl).toBe("http://supabase-a:8000");
    expect(second.internalUrl).toBe("http://supabase-b:8000");
    expect(first.publishableKey).not.toBe(second.publishableKey);
  });
});
