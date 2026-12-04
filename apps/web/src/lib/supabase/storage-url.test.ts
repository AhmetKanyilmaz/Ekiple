import { afterEach, describe, expect, it, vi } from "vitest";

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

import { publicStorageUrl } from "./storage-url";

afterEach(() => vi.unstubAllEnvs());

describe("public document download URLs", () => {
  it("routes signed downloads through the demo gateway without changing the signature", () => {
    vi.stubEnv("DEMO_MODE", "true");
    vi.stubEnv("DEMO_OWNER_USER_ID", "d3000000-0000-4000-8000-000000001001");
    vi.stubEnv(
      "SUPABASE_SERVER_URL",
      "https://abcdefghijklmnopqrst.supabase.co",
    );
    expect(
      publicStorageUrl(
        "https://abcdefghijklmnopqrst.supabase.co/storage/v1/object/sign/employee-documents/demo/file.pdf?token=a%2Bb&download=My%20File.pdf",
      ),
    ).toBe(
      "https://demo-api.example.com/storage/v1/object/sign/employee-documents/demo/file.pdf?token=a%2Bb&download=My%20File.pdf",
    );
  });
  it("preserves normal deployment URLs", () => {
    vi.stubEnv("DEMO_MODE", "false");
    expect(
      publicStorageUrl("https://storage.example.com/file.pdf?token=a"),
    ).toBe("https://storage.example.com/file.pdf?token=a");
  });
  it("accepts an upstream origin configured with a trailing slash", () => {
    vi.stubEnv("DEMO_MODE", "true");
    vi.stubEnv("DEMO_OWNER_USER_ID", "d3000000-0000-4000-8000-000000001001");
    vi.stubEnv(
      "SUPABASE_SERVER_URL",
      "https://abcdefghijklmnopqrst.supabase.co/",
    );
    expect(
      publicStorageUrl(
        "https://abcdefghijklmnopqrst.supabase.co/storage/v1/object/sign/docs/file?token=signed",
      ),
    ).toBe(
      "https://demo-api.example.com/storage/v1/object/sign/docs/file?token=signed",
    );
  });
  it("rejects unexpected upstream download URLs in demo mode", () => {
    vi.stubEnv("DEMO_MODE", "true");
    vi.stubEnv("DEMO_OWNER_USER_ID", "d3000000-0000-4000-8000-000000001001");
    vi.stubEnv(
      "SUPABASE_SERVER_URL",
      "https://abcdefghijklmnopqrst.supabase.co",
    );
    expect(() =>
      publicStorageUrl("https://evil.example.com/storage/v1/object/sign/x"),
    ).toThrow();
  });
});
