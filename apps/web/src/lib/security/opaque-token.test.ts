import { describe, expect, it } from "vitest";

import { createOpaqueToken, hashOpaqueToken } from "./opaque-token";

describe("opaque activation tokens", () => {
  it("creates 256-bit base64url tokens", () => {
    const first = createOpaqueToken();
    const second = createOpaqueToken();

    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(second).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(first).not.toBe(second);
  });

  it("hashes tokens deterministically without retaining the raw value", () => {
    const token = createOpaqueToken();
    const digest = hashOpaqueToken(token);

    expect(digest).toMatch(/^[0-9a-f]{64}$/);
    expect(digest).toBe(hashOpaqueToken(token));
    expect(digest).not.toContain(token);
  });
});
