import { describe, expect, it } from "vitest";

import {
  installationManifestV1Schema,
  isCompatibleServerVersion,
  parseInstallationManifest,
} from "./installation";

const validManifest = {
  prefix: "EKIPLE-CONNECTION",
  version: 1,
  installationId: "eb1e7878-9625-4c36-ae48-c1d33c899e00",
  installationName: "Ekiple Merkez",
  apiOrigin: "https://panel.example.com",
  supabaseOrigin: "https://auth.example.com",
  publishableKey: "sb_publishable_public-example-key",
  serverVersion: "1.4.2",
};

describe("installation connection manifest v1", () => {
  it("accepts a public HTTPS manifest and normalizes its public values", () => {
    expect(parseInstallationManifest(validManifest)).toEqual(validManifest);
  });

  it.each([
    ["http://192.168.1.40:3000", "http://192.168.1.40:55321"],
    ["http://cafe.local:3000", "http://cafe.local:55321"],
  ])("accepts a private LAN manifest (%s)", (apiOrigin, supabaseOrigin) => {
    expect(
      installationManifestV1Schema.safeParse({
        ...validManifest,
        apiOrigin,
        supabaseOrigin,
      }).success,
    ).toBe(true);
  });

  it.each([
    {
      apiOrigin: "http://public.example.com",
      supabaseOrigin: "http://public.example.com",
    },
    {
      apiOrigin: "http://127.0.0.1:3000",
      supabaseOrigin: "http://127.0.0.1:55321",
    },
    {
      apiOrigin: "https://user:pass@example.com",
      supabaseOrigin: "https://auth.example.com",
    },
    {
      apiOrigin: "https://localhost:3000",
      supabaseOrigin: "https://localhost:55321",
    },
    { apiOrigin: "https://[::1]:3000", supabaseOrigin: "https://[::1]:55321" },
  ])("rejects unsafe origins: %o", (origins) => {
    expect(
      installationManifestV1Schema.safeParse({ ...validManifest, ...origins })
        .success,
    ).toBe(false);
  });

  it.each([
    { publishableKey: "service_role-super-secret" },
    { publishableKey: "sb_secret_server-key" },
    { publishableKey: "e30.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.signature" },
    { prefix: "EKIPLE-ATTENDANCE" },
    { version: 2 },
    { installationId: "not-a-uuid" },
    { unexpected: "secret" },
  ])("rejects invalid or secret-shaped manifest data: %o", (override) => {
    expect(
      installationManifestV1Schema.safeParse({ ...validManifest, ...override })
        .success,
    ).toBe(false);
  });

  it("accepts only compatible semantic-version majors", () => {
    expect(isCompatibleServerVersion("1.9.0", "1.4.2")).toBe(true);
    expect(isCompatibleServerVersion("2.0.0", "1.4.2")).toBe(false);
    expect(isCompatibleServerVersion("not-semver", "1.4.2")).toBe(false);
  });
});
