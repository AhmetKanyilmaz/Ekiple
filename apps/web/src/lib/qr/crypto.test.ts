import { describe, expect, it } from "vitest";

import {
  createQrChallenge,
  parseQrChallenge,
  verifyQrChallenge,
} from "./crypto";

const entryPointId = "00000000-0000-4000-8000-000000000001";
const secret = "test-signing-secret-with-at-least-32-characters";

describe("rotating QR challenge", () => {
  it("accepts the current sixty-second window", () => {
    const challenge = createQrChallenge(entryPointId, 2, secret, 120_000);
    expect(
      verifyQrChallenge(challenge.token, entryPointId, 2, secret, 150_000),
    ).toBe(true);
  });

  it("accepts the previous window for only fifteen seconds", () => {
    const challenge = createQrChallenge(entryPointId, 2, secret, 120_000);
    expect(
      verifyQrChallenge(challenge.token, entryPointId, 2, secret, 181_000),
    ).toBe(true);
    expect(
      verifyQrChallenge(challenge.token, entryPointId, 2, secret, 196_000),
    ).toBe(false);
  });

  it("rejects tampering and security rotation", () => {
    const challenge = createQrChallenge(entryPointId, 2, secret, 120_000);
    expect(
      verifyQrChallenge(
        `${challenge.token}x`,
        entryPointId,
        2,
        secret,
        130_000,
      ),
    ).toBe(false);
    expect(
      verifyQrChallenge(challenge.token, entryPointId, 3, secret, 130_000),
    ).toBe(false);
  });

  it("extracts only signed challenge routing fields", () => {
    const challenge = createQrChallenge(entryPointId, 2, secret, 120_000);
    expect(parseQrChallenge(challenge.token)).toEqual({
      entryPointId,
      securityVersion: 2,
      window: 2,
    });
  });
});
