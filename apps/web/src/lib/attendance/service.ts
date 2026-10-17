import type { AttendanceSession, Database } from "@workforce/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";

import { ApiProblem } from "../api/problem";

type SessionRow = Database["public"]["Tables"]["attendance_sessions"]["Row"];

export async function getAttendanceSession(
  supabase: SupabaseClient<Database>,
  sessionId: string,
) {
  const { data, error } = await supabase
    .from("attendance_sessions")
    .select("*")
    .eq("id", sessionId)
    .maybeSingle();
  if (error) throw new ApiProblem("INTERNAL_ERROR", 500);
  if (!data) throw new ApiProblem("NOT_FOUND", 404);
  return mapSession(supabase, data);
}

export async function getCurrentAttendance(supabase: SupabaseClient<Database>) {
  const { data, error } = await supabase
    .from("attendance_sessions")
    .select("*")
    .in("state", ["WORKING", "ON_BREAK"])
    .maybeSingle();
  if (error) throw new ApiProblem("INTERNAL_ERROR", 500);
  return data ? mapSession(supabase, data) : null;
}

export async function listAttendanceHistory(
  supabase: SupabaseClient<Database>,
  limit = 50,
) {
  const { data, error } = await supabase
    .from("attendance_sessions")
    .select("*")
    .order("check_in_at", { ascending: false })
    .limit(Math.min(limit, 100));
  if (error) throw new ApiProblem("INTERNAL_ERROR", 500);
  return Promise.all(data.map((session) => mapSession(supabase, session)));
}

async function mapSession(
  supabase: SupabaseClient<Database>,
  row: SessionRow,
): Promise<AttendanceSession> {
  const { data: branch, error } = await supabase
    .from("branches")
    .select("name")
    .eq("id", row.branch_id)
    .maybeSingle();
  if (error) throw new ApiProblem("INTERNAL_ERROR", 500);
  return {
    id: row.id,
    employeeId: row.employee_id,
    branchId: row.branch_id,
    branchName: branch?.name ?? "Erişilemeyen şube",
    shiftAssignmentId: row.shift_assignment_id,
    state: row.state,
    checkInAt: row.check_in_at,
    checkOutAt: row.check_out_at,
    currentBreakStartedAt: row.current_break_started_at,
    totalBreakSeconds: row.total_break_seconds,
    netWorkSeconds: row.net_work_seconds,
    isUnscheduled: row.is_unscheduled,
    shiftBranchMismatch: row.shift_branch_mismatch,
    checkoutBranchMismatch: row.checkout_branch_mismatch,
    breakDurationExceeded: row.break_duration_exceeded,
    potentialMissingCheckout: row.potential_missing_checkout,
    lateBeyondToleranceSeconds: row.late_beyond_tolerance_seconds,
    earlyDepartureBeyondToleranceSeconds:
      row.early_departure_beyond_tolerance_seconds,
  };
}

export function mapAttendanceCommandError(error: {
  code?: string;
  message?: string;
}) {
  if (error.code === "P0001" && error.message?.includes("PERIOD_CLOSED")) {
    return new ApiProblem("PERIOD_CLOSED", 409);
  }
  if (error.code === "P0003") {
    return new ApiProblem("UNSCHEDULED_CONFIRMATION_REQUIRED", 409);
  }
  if (error.code === "23514" || error.code === "23505") {
    return new ApiProblem("ATTENDANCE_INVALID_TRANSITION", 409);
  }
  if (error.code === "42501") return new ApiProblem("FORBIDDEN", 403);
  if (error.code === "P0002") return new ApiProblem("NOT_FOUND", 404);
  return new ApiProblem("INTERNAL_ERROR", 500);
}
