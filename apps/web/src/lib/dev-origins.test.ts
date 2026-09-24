import { describe, expect, it } from "vitest";

import { buildAllowedDevOrigins } from "./dev-origins";

describe("buildAllowedDevOrigins", () => {
  it("allows non-internal IPv4 interfaces used by phones on the LAN", () => {
    expect(
      buildAllowedDevOrigins([
        { address: "127.0.0.1", family: "IPv4", internal: true },
        { address: "192.168.1.39", family: "IPv4", internal: false },
        { address: "172.30.48.1", family: "IPv4", internal: false },
        { address: "fe80::1", family: "IPv6", internal: false },
      ]),
    ).toEqual(["127.0.0.1", "192.168.1.39", "172.30.48.1"]);
  });

  it("adds explicitly configured tunnel hosts without protocols or duplicates", () => {
    expect(
      buildAllowedDevOrigins(
        [{ address: "192.168.1.39", family: "IPv4", internal: false }],
        "https://panel.example.com, panel.example.com",
      ),
    ).toEqual(["127.0.0.1", "192.168.1.39", "panel.example.com"]);
  });
});
