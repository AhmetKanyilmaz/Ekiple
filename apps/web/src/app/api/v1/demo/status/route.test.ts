import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { GET } from "./route";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("demo status", () => {
  it("reveals only disabled status in normal mode", async () => {
    vi.stubEnv("DEMO_MODE", undefined);
    const response = await GET();
    expect(await response.json()).toEqual({
      enabled: false,
      shared: false,
      resetsAt: null,
    });
  });

  it.each([
    ["2026-12-04T23:59:59.999Z", "2026-12-05T00:00:00.000Z"],
    ["2026-12-04T12:00:00.000Z", "2026-12-04T13:00:00.000Z"],
  ])(
    "reports the next UTC hour at %s without private settings",
    async (now, resetsAt) => {
      vi.stubEnv("DEMO_MODE", "true");
      vi.stubEnv("DEMO_OWNER_USER_ID", "d3000000-0000-4000-8000-000000001001");
      vi.useFakeTimers();
      vi.setSystemTime(new Date(now));
      const response = await GET();
      expect(await response.json()).toEqual({
        enabled: true,
        shared: true,
        resetsAt,
      });
      expect(response.headers.get("cache-control")).toContain("no-store");
    },
  );

  it("recomputes the next hour for each request", async () => {
    vi.stubEnv("DEMO_MODE", "true");
    vi.stubEnv("DEMO_OWNER_USER_ID", "d3000000-0000-4000-8000-000000001001");
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-04T12:59:00Z"));
    expect((await (await GET()).json()).resetsAt).toBe(
      "2026-12-04T13:00:00.000Z",
    );
    vi.setSystemTime(new Date("2026-12-04T13:00:00Z"));
    expect((await (await GET()).json()).resetsAt).toBe(
      "2026-12-04T14:00:00.000Z",
    );
  });
});
