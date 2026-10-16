import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiProblem } from "../api/problem";

import { authenticateInternalJob } from "./authenticate-internal-job";

const originalSecret = process.env.INTERNAL_JOB_SECRET;

afterEach(() => {
  if (originalSecret === undefined) delete process.env.INTERNAL_JOB_SECRET;
  else process.env.INTERNAL_JOB_SECRET = originalSecret;
  vi.restoreAllMocks();
});

describe("authenticateInternalJob", () => {
  it.each([
    [undefined, undefined],
    ["configured-secret", "short"],
    ["configured-secret", "configured-secrex"],
  ])("rejects an invalid job credential", (configured, supplied) => {
    if (configured === undefined) delete process.env.INTERNAL_JOB_SECRET;
    else process.env.INTERNAL_JOB_SECRET = configured;
    const request = new Request("http://localhost/internal", {
      headers: supplied ? { authorization: `Bearer ${supplied}` } : {},
    });

    try {
      authenticateInternalJob(request);
      throw new Error("Expected authentication to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiProblem);
      expect((error as ApiProblem).code).toBe("AUTH_INVALID");
      expect((error as ApiProblem).status).toBe(401);
    }
  });

  it("accepts an exact bearer secret without logging credentials", () => {
    process.env.INTERNAL_JOB_SECRET = "configured-secret";
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const request = new Request("http://localhost/internal", {
      headers: { authorization: "Bearer configured-secret" },
    });

    expect(authenticateInternalJob(request)).toBeUndefined();
    expect(log).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });
});
