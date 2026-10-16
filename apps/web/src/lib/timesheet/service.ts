import {
  timesheetClosurePreviewSchema,
  timesheetPeriodSchema,
  type CloseTimesheetPeriodInput,
  type Database,
  type ReopenTimesheetPeriodInput,
  type TimesheetClosurePreview,
  type TimesheetPeriod,
} from "@workforce/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";

import { ApiProblem } from "../api/problem";

export async function previewTimesheetClosure(
  supabase: SupabaseClient<Database>,
  input: CloseTimesheetPeriodInput,
): Promise<TimesheetClosurePreview> {
  const { data, error } = await supabase.rpc("preview_timesheet_closure", {
    p_branch_id: input.branchId,
    p_period_month: input.periodMonth,
  });
  if (error) throw mapTimesheetError(error);
  const parsed = timesheetClosurePreviewSchema.safeParse(data);
  if (!parsed.success) throw new ApiProblem("INTERNAL_ERROR", 500);
  return parsed.data;
}

export async function closeTimesheetPeriod(
  supabase: SupabaseClient<Database>,
  input: CloseTimesheetPeriodInput,
): Promise<string> {
  const { data, error } = await supabase.rpc("close_timesheet_period", {
    p_branch_id: input.branchId,
    p_period_month: input.periodMonth,
  });
  if (error) throw mapTimesheetError(error);
  if (!data) throw new ApiProblem("INTERNAL_ERROR", 500);
  return data;
}

export async function reopenTimesheetPeriod(
  supabase: SupabaseClient<Database>,
  input: ReopenTimesheetPeriodInput,
): Promise<void> {
  const { error } = await supabase.rpc("reopen_timesheet_period", {
    p_period_id: input.periodId,
    p_reason: input.reason,
  });
  if (error) throw mapTimesheetError(error);
}

export async function listTimesheetPeriods(
  supabase: SupabaseClient<Database>,
  branchId?: string,
): Promise<TimesheetPeriod[]> {
  let query = supabase
    .from("timesheet_periods")
    .select("*")
    .order("period_month", { ascending: false })
    .limit(120);
  if (branchId) query = query.eq("branch_id", branchId);
  const { data, error } = await query;
  if (error) throw mapTimesheetError(error);
  return data.map((period) =>
    timesheetPeriodSchema.parse({
      id: period.id,
      branchId: period.branch_id,
      periodMonth: period.period_month,
      status: period.status,
      currentVersion: period.current_version,
      closedAt: period.closed_at,
      closedBy: period.closed_by,
      reopenedAt: period.reopened_at,
      reopenReason: period.reopen_reason,
    }),
  );
}

export function mapTimesheetError(error: { code?: string; message?: string }) {
  if (error.code === "P0001" && error.message?.includes("TIMESHEET_BLOCKED"))
    return new ApiProblem("TIMESHEET_BLOCKED", 409);
  if (error.code === "P0001" && error.message?.includes("PERIOD_CLOSED"))
    return new ApiProblem("PERIOD_CLOSED", 409);
  if (error.code === "42501") return new ApiProblem("FORBIDDEN", 403);
  if (error.code === "P0002") return new ApiProblem("NOT_FOUND", 404);
  if (error.code === "22023") return new ApiProblem("INVALID_REQUEST", 400);
  if (["23505", "23514"].includes(error.code ?? ""))
    return new ApiProblem("CONFLICT", 409);
  return new ApiProblem("INTERNAL_ERROR", 500);
}
