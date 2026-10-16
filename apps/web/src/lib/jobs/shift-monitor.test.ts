import { afterEach, describe, expect, it } from "vitest";

import type { Database } from "@workforce/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";

import { ApiProblem } from "../api/problem";
import { authenticateInternalJob } from "./authenticate-internal-job";
import { runShiftMonitor } from "./shift-monitor";

const originalSecret = process.env.INTERNAL_JOB_SECRET;

afterEach(() => {
  if (originalSecret === undefined) delete process.env.INTERNAL_JOB_SECRET;
  else process.env.INTERNAL_JOB_SECRET = originalSecret;
});

describe("shift monitor job", () => {
  it("rejects a request without the internal job secret", () => {
    process.env.INTERNAL_JOB_SECRET = "monitor-secret";

    expect(() =>
      authenticateInternalJob(new Request("http://localhost/job")),
    ).toThrowError("AUTH_INVALID");
  });

  it("returns the validated RPC counters", async () => {
    const rpc = async () => ({
      data: {
        alertsResolved: 2,
        noShowsCreated: 3,
        remindersCreated: 4,
      },
      error: null,
    });
    const client = { rpc } as unknown as SupabaseClient<Database>;

    await expect(runShiftMonitor(client)).resolves.toEqual({
      alertsResolved: 2,
      noShowsCreated: 3,
      remindersCreated: 4,
    });
  });

  it("maps an RPC failure to a private internal error", async () => {
    const client = {
      rpc: async () => ({ data: null, error: { code: "XX000" } }),
    } as unknown as SupabaseClient<Database>;

    const error = await runShiftMonitor(client).catch((reason) => reason);
    expect(error).toBeInstanceOf(ApiProblem);
    expect((error as ApiProblem).code).toBe("INTERNAL_ERROR");
    expect((error as ApiProblem).status).toBe(500);
  });

  it("rejects a malformed RPC payload", async () => {
    const client = {
      rpc: async () => ({ data: { remindersCreated: -1 }, error: null }),
    } as unknown as SupabaseClient<Database>;

    const error = await runShiftMonitor(client).catch((reason) => reason);
    expect(error).toBeInstanceOf(ApiProblem);
    expect((error as ApiProblem).code).toBe("INTERNAL_ERROR");
    expect((error as ApiProblem).status).toBe(500);
  });
});
