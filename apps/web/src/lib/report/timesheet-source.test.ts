import type { Database, TimesheetSummary } from "@workforce/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";

import { buildTimesheetReport } from "./service";

const branchId = "c4000000-0000-4000-8000-000000000001";
const periodId = "c6000000-0000-4000-8000-000000000001";
const snapshotRow: TimesheetSummary = {
  employeeId: "c5000000-0000-4000-8000-000000000001",
  employeeName: "Ayşe Çalışan",
  employeeNumber: "TS-001",
  workedSeconds: 27000,
  breakSeconds: 1800,
  scheduledSeconds: 28800,
  attendedDays: 1,
  scheduledDays: 1,
  noShowDays: 0,
  missingCheckoutCount: 0,
  lateCount: 0,
  leaveDays: { annual: 1, sick: 0, unpaid: 0, excuse: 0, other: 0 },
  annualLeaveBalanceDays: 12,
};

function queryResult<T>(data: T) {
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    order: vi.fn(() => query),
    maybeSingle: vi.fn().mockResolvedValue({ data, error: null }),
    then: (resolve: (value: { data: T; error: null }) => unknown) =>
      Promise.resolve({ data, error: null }).then(resolve),
  };
  return query;
}

describe("buildTimesheetReport", () => {
  it("reads the latest immutable snapshot for a closed full branch month", async () => {
    const periodQuery = queryResult({
      id: periodId,
      current_version: 2,
      closed_at: "2026-11-01T09:00:00.000Z",
    });
    const snapshotsQuery = queryResult([{ summary: snapshotRow }]);
    const from = vi.fn((table: string) =>
      table === "timesheet_periods" ? periodQuery : snapshotsQuery,
    );
    const buildLive = vi.fn();

    const result = await buildTimesheetReport(
      { from } as unknown as SupabaseClient<Database>,
      { from: "2026-10-01", to: "2026-10-31", branchId },
      { buildLive },
    );

    expect(result).toEqual({
      source: "SNAPSHOT",
      period: {
        id: periodId,
        version: 2,
        closedAt: "2026-11-01T09:00:00.000Z",
      },
      rows: [snapshotRow],
    });
    expect(buildLive).not.toHaveBeenCalled();
  });

  it.each([
    { from: "2026-10-02", to: "2026-10-31", branchId },
    { from: "2026-10-01", to: "2026-11-30", branchId },
    { from: "2026-10-01", to: "2026-10-31" },
  ])(
    "keeps partial, multi-month, or all-branch reports live",
    async (query) => {
      const from = vi.fn();
      const buildLive = vi.fn().mockResolvedValue([snapshotRow]);

      await expect(
        buildTimesheetReport(
          { from } as unknown as SupabaseClient<Database>,
          query,
          { buildLive },
        ),
      ).resolves.toEqual({ source: "LIVE", period: null, rows: [snapshotRow] });
      expect(from).not.toHaveBeenCalled();
    },
  );
});
