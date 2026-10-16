import type { Database } from "@workforce/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";

import { ApiProblem } from "../api/problem";
import {
  closeTimesheetPeriod,
  mapTimesheetError,
  previewTimesheetClosure,
  reopenTimesheetPeriod,
} from "./service";

const branchId = "c4000000-0000-4000-8000-000000000001";
const periodId = "c6000000-0000-4000-8000-000000000001";

describe("timesheet period service", () => {
  it("previews using only branch and month and validates the RPC response", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: {
        branchId,
        periodMonth: "2026-10-01",
        status: "OPEN",
        currentVersion: 0,
        canClose: true,
        blockers: [],
      },
      error: null,
    });

    await expect(
      previewTimesheetClosure({ rpc } as unknown as SupabaseClient<Database>, {
        branchId,
        periodMonth: "2026-10-01",
      }),
    ).resolves.toMatchObject({ canClose: true, status: "OPEN" });
    expect(rpc).toHaveBeenCalledWith("preview_timesheet_closure", {
      p_branch_id: branchId,
      p_period_month: "2026-10-01",
    });
  });

  it("closes and reopens without accepting tenant or role input", async () => {
    const rpc = vi
      .fn()
      .mockResolvedValueOnce({ data: periodId, error: null })
      .mockResolvedValueOnce({ data: null, error: null });
    const client = { rpc } as unknown as SupabaseClient<Database>;

    await expect(
      closeTimesheetPeriod(client, {
        branchId,
        periodMonth: "2026-10-01",
      }),
    ).resolves.toBe(periodId);
    await expect(
      reopenTimesheetPeriod(client, {
        periodId,
        reason: "Bordro düzeltmesi gerekiyor",
      }),
    ).resolves.toBeUndefined();
    expect(rpc).toHaveBeenNthCalledWith(1, "close_timesheet_period", {
      p_branch_id: branchId,
      p_period_month: "2026-10-01",
    });
    expect(rpc).toHaveBeenNthCalledWith(2, "reopen_timesheet_period", {
      p_period_id: periodId,
      p_reason: "Bordro düzeltmesi gerekiyor",
    });
  });

  it.each([
    [{ code: "P0001", message: "TIMESHEET_BLOCKED" }, "TIMESHEET_BLOCKED", 409],
    [{ code: "42501", message: "denied" }, "FORBIDDEN", 403],
    [{ code: "P0002", message: "missing" }, "NOT_FOUND", 404],
    [{ code: "22023", message: "invalid" }, "INVALID_REQUEST", 400],
  ])(
    "maps database errors without leaking internals",
    (databaseError, code, status) => {
      const error = mapTimesheetError(databaseError);
      expect(error).toBeInstanceOf(ApiProblem);
      expect(error.code).toBe(code);
      expect(error.status).toBe(status);
    },
  );
});
