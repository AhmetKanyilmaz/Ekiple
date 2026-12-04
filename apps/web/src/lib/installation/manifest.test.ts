import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { buildInstallationManifest } from "./manifest";

const baseEnvironment = {
  APP_URL: "https://panel.example.com",
  SUPABASE_INTERNAL_URL: "http://supabase-kong:8000",
  SUPABASE_PUBLIC_URL: "https://auth.example.com",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_public-example-key",
  SUPABASE_SECRET_KEY: "this-must-never-be-returned",
  INSTALLATION_ID: "eb1e7878-9625-4c36-ae48-c1d33c899e00",
  INSTALLATION_NAME: "Ekiple Merkez",
  APP_VERSION: "1.4.2",
};

describe("installation manifest builder", () => {
  it("returns only the public connection fields", () => {
    const manifest = buildInstallationManifest(baseEnvironment);

    expect(manifest).toEqual({
      prefix: "EKIPLE-CONNECTION",
      version: 1,
      installationId: baseEnvironment.INSTALLATION_ID,
      installationName: "Ekiple Merkez",
      apiOrigin: "https://panel.example.com",
      supabaseOrigin: "https://auth.example.com",
      publishableKey: baseEnvironment.SUPABASE_PUBLISHABLE_KEY,
      serverVersion: "1.4.2",
    });
    expect(JSON.stringify(manifest)).not.toContain(
      baseEnvironment.SUPABASE_SECRET_KEY,
    );
    expect(Object.keys(manifest)).not.toContain("secretKey");
  });

  it("rejects an HTTP hostname that is not private LAN", () => {
    expect(() =>
      buildInstallationManifest({
        ...baseEnvironment,
        APP_URL: "http://panel.example.com",
        SUPABASE_PUBLIC_URL: "http://auth.example.com",
      }),
    ).toThrow();
  });
});
