import { describe, expect, it, vi } from "vitest";

import {
  fetchConnectionManifest,
  parseConnectionQr,
  requiresLanAcknowledgement,
} from "./connection-qr";

const manifest = {
  prefix: "EKIPLE-CONNECTION",
  version: 1,
  installationId: "eb1e7878-9625-4c36-ae48-c1d33c899e00",
  installationName: "Ekiple Merkez",
  apiOrigin: "https://panel.example.com",
  supabaseOrigin: "https://auth.example.com",
  publishableKey: "sb_publishable_public-example-key",
  serverVersion: "1.4.2",
} as const;

describe("mobile connection QR", () => {
  it("parses the installation QR prefix and manifest", () => {
    expect(
      parseConnectionQr(`EKIPLE-CONNECTION:${JSON.stringify(manifest)}`),
    ).toEqual(manifest);
  });

  it("rejects a server with an incompatible major version", () => {
    expect(() =>
      parseConnectionQr(
        `EKIPLE-CONNECTION:${JSON.stringify({ ...manifest, serverVersion: "2.0.0" })}`,
        "1.0.0",
      ),
    ).toThrow("INCOMPATIBLE_SERVER_VERSION");
  });

  it.each([
    "not-json",
    `EKIPLE-ATTENDANCE:${JSON.stringify(manifest)}`,
    `EKIPLE-ACTIVATION:${JSON.stringify(manifest)}`,
    `EKIPLE-CONNECTION:${JSON.stringify({ ...manifest, apiOrigin: "http://public.example.com" })}`,
    `EKIPLE-CONNECTION:${JSON.stringify({ ...manifest, publishableKey: "sb_secret_leaked" })}`,
  ])("rejects malformed or non-connection QR content", (value) => {
    expect(() => parseConnectionQr(value)).toThrow();
  });

  it("fetches and verifies the server manifest before accepting manual input", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json(manifest));

    await expect(
      fetchConnectionManifest("https://panel.example.com", fetcher),
    ).resolves.toEqual(manifest);
    expect(fetcher).toHaveBeenCalledWith(
      "https://panel.example.com/api/v1/installation/manifest",
      expect.objectContaining({ redirect: "error" }),
    );
  });

  it("rejects a manifest served from a different host than entered", async () => {
    await expect(
      fetchConnectionManifest("https://typed.example.com", async () =>
        Response.json(manifest),
      ),
    ).rejects.toThrow();
  });

  it("rejects public HTTP before making a network request", async () => {
    const fetcher = vi.fn();
    await expect(
      fetchConnectionManifest("http://untrusted.example.com", fetcher),
    ).rejects.toThrow();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("requires explicit acknowledgement for unencrypted LAN connections", () => {
    expect(requiresLanAcknowledgement(manifest)).toBe(false);
    expect(
      requiresLanAcknowledgement({
        ...manifest,
        apiOrigin: "http://192.168.1.40:3000",
        supabaseOrigin: "http://192.168.1.40:55321",
      }),
    ).toBe(true);
  });
});
