import type { Database, ReportQuery, ReportRow } from "@workforce/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";

import { ApiProblem } from "@/lib/api/problem";

import { istanbulDayBounds, validateReportRange } from "./range";

type Session = Database["public"]["Tables"]["attendance_sessions"]["Row"];
type Shift = Database["public"]["Tables"]["shift_assignments"]["Row"];

export async function buildReport(
  supabase: SupabaseClient<Database>,
  query: ReportQuery,
): Promise<ReportRow[]> {
  validateReportRange(query.from, query.to);
  const bounds = istanbulDayBounds(query.from, query.to);
  let sessionsQuery = supabase
    .from("attendance_sessions")
    .select("*")
    .gte("check_in_at", bounds.fromTimestamp)
    .lt("check_in_at", bounds.toTimestampExclusive)
    .order("check_in_at", { ascending: false });
  let shiftsQuery = supabase
    .from("shift_assignments")
    .select("*")
    .gte("planned_local_date", query.from)
    .lte("planned_local_date", query.to)
    .eq("status", "SCHEDULED")
    .order("planned_start_at", { ascending: false });
  if (query.branchId) {
    sessionsQuery = sessionsQuery.eq("branch_id", query.branchId);
    shiftsQuery = shiftsQuery.eq("branch_id", query.branchId);
  }
  if (query.employeeId) {
    sessionsQuery = sessionsQuery.eq("employee_id", query.employeeId);
    shiftsQuery = shiftsQuery.eq("employee_id", query.employeeId);
  }
  const [sessionsResult, shiftsResult, employeesResult, branchesResult] =
    await Promise.all([
      sessionsQuery,
      shiftsQuery,
      supabase.from("employees").select("id, full_name, employee_number"),
      supabase.from("branches").select("id, name"),
    ]);
  if (
    sessionsResult.error ||
    shiftsResult.error ||
    employeesResult.error ||
    branchesResult.error
  ) {
    throw new ApiProblem("INTERNAL_ERROR", 500);
  }
  const employeeMap = new Map(
    employeesResult.data.map((item) => [item.id, item]),
  );
  const branchMap = new Map(
    branchesResult.data.map((item) => [item.id, item.name]),
  );
  const attendedShiftIds = new Set(
    sessionsResult.data.flatMap((item) =>
      item.shift_assignment_id ? [item.shift_assignment_id] : [],
    ),
  );
  const sessionRows = sessionsResult.data.map((session) =>
    sessionToRow(session, employeeMap, branchMap),
  );
  const now = Date.now();
  const absenceRows = shiftsResult.data
    .filter(
      (shift) =>
        !attendedShiftIds.has(shift.id) &&
        new Date(shift.planned_end_at).getTime() < now,
    )
    .map((shift) => shiftToAbsenceRow(shift, employeeMap, branchMap));
  return [...sessionRows, ...absenceRows]
    .filter((row) => matchesOutcome(row, query.outcome))
    .sort((a, b) => b.localDate.localeCompare(a.localDate));
}

function sessionToRow(
  session: Session,
  employees: Map<
    string,
    { id: string; full_name: string; employee_number: string }
  >,
  branches: Map<string, string>,
): ReportRow {
  const employee = employees.get(session.employee_id);
  return {
    id: session.id,
    localDate: localDate(session.check_in_at),
    employeeId: session.employee_id,
    employeeName: employee?.full_name ?? "Erişilemeyen çalışan",
    employeeNumber: employee?.employee_number ?? "—",
    branchId: session.branch_id,
    branchName: branches.get(session.branch_id) ?? "Erişilemeyen şube",
    outcome:
      session.state === "MISSING_CHECKOUT" ? "MISSING_CHECKOUT" : "ATTENDED",
    plannedStartAt: session.planned_start_at,
    plannedEndAt: session.planned_end_at,
    checkInAt: session.check_in_at,
    checkOutAt: session.check_out_at,
    totalBreakSeconds: session.total_break_seconds,
    netWorkSeconds: session.net_work_seconds,
    lateBeyondToleranceSeconds: session.late_beyond_tolerance_seconds,
    earlyDepartureBeyondToleranceSeconds:
      session.early_departure_beyond_tolerance_seconds,
    isUnscheduled: session.is_unscheduled,
    branchMismatch:
      session.shift_branch_mismatch || session.checkout_branch_mismatch,
    breakDurationExceeded: session.break_duration_exceeded,
    hasCorrection: session.has_correction,
  };
}

function shiftToAbsenceRow(
  shift: Shift,
  employees: Map<
    string,
    { id: string; full_name: string; employee_number: string }
  >,
  branches: Map<string, string>,
): ReportRow {
  const employee = employees.get(shift.employee_id);
  return {
    id: `shift:${shift.id}`,
    localDate: shift.planned_local_date,
    employeeId: shift.employee_id,
    employeeName: employee?.full_name ?? "Erişilemeyen çalışan",
    employeeNumber: employee?.employee_number ?? "—",
    branchId: shift.branch_id,
    branchName: branches.get(shift.branch_id) ?? "Erişilemeyen şube",
    outcome: shift.absence_excused_at ? "EXCUSED_ABSENCE" : "NO_SHOW",
    plannedStartAt: shift.planned_start_at,
    plannedEndAt: shift.planned_end_at,
    checkInAt: null,
    checkOutAt: null,
    totalBreakSeconds: 0,
    netWorkSeconds: null,
    lateBeyondToleranceSeconds: null,
    earlyDepartureBeyondToleranceSeconds: null,
    isUnscheduled: false,
    branchMismatch: false,
    breakDurationExceeded: false,
    hasCorrection: false,
  };
}

function matchesOutcome(row: ReportRow, filter?: ReportQuery["outcome"]) {
  if (!filter) return true;
  if (
    ["ATTENDED", "NO_SHOW", "EXCUSED_ABSENCE", "MISSING_CHECKOUT"].includes(
      filter,
    )
  )
    return row.outcome === filter;
  if (filter === "UNSCHEDULED") return row.isUnscheduled;
  if (filter === "BRANCH_MISMATCH") return row.branchMismatch;
  if (filter === "LATE") return (row.lateBeyondToleranceSeconds ?? 0) > 0;
  if (filter === "EARLY_DEPARTURE")
    return (row.earlyDepartureBeyondToleranceSeconds ?? 0) > 0;
  if (filter === "BREAK_EXCEEDED") return row.breakDurationExceeded;
  if (filter === "CORRECTED") return row.hasCorrection;
  return true;
}

function localDate(timestamp: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(timestamp));
}
