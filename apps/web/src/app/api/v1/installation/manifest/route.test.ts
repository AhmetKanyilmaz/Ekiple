import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/installation/manifest", () => ({
  getInstallationManifest: vi.fn(),
}));

import { getInstallationManifest } from "@/lib/installation/manifest";
import { GET } from "./route";

afterEach(() => vi.clearAllMocks());

describe("installation manifest endpoint", () => {
  it("returns the versioned public manifest without cache or secret fields", async () => {
    vi.mocked(getInstallationManifest).mockReturnValue({
      prefix: "EKIPLE-CONNECTION",
      version: 1,
      installationId: "eb1e7878-9625-4c36-ae48-c1d33c899e00",
      installationName: "Ekiple Merkez",
      apiOrigin: "https://panel.example.com",
      supabaseOrigin: "https://auth.example.com",
      publishableKey: "sb_publishable_public-example-key",
      serverVersion: "1.4.2",
    });

    const response = await GET();
    const body = await response.json();

    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(body).toHaveProperty("prefix", "EKIPLE-CONNECTION");
    expect(body).not.toHaveProperty("secretKey");
  });
});
