import { describe, expect, it } from "vitest";

import type { Database } from "@workforce/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";

import { ApiProblem } from "../api/problem";
import { runDocumentExpiryDetection } from "./document-expiry";

describe("document expiry job", () => {
  it("passes the Istanbul local day to the expiry RPC and validates counters", async () => {
    const rpc = async (name: string, args: Record<string, unknown>) => ({
      data:
        name === "detect_expiring_documents" && args.p_today === "2026-10-19"
          ? { documentsMatched: 4, notificationsCreated: 8 }
          : null,
      error: null,
    });
    const client = { rpc } as unknown as SupabaseClient<Database>;

    await expect(
      runDocumentExpiryDetection(client, "2026-10-19"),
    ).resolves.toEqual({ documentsMatched: 4, notificationsCreated: 8 });
  });

  it("keeps database failures private", async () => {
    const client = {
      rpc: async () => ({ data: null, error: { code: "XX000" } }),
    } as unknown as SupabaseClient<Database>;

    const error = await runDocumentExpiryDetection(client, "2026-10-19").catch(
      (reason) => reason,
    );
    expect(error).toBeInstanceOf(ApiProblem);
    expect((error as ApiProblem).code).toBe("INTERNAL_ERROR");
  });
});
