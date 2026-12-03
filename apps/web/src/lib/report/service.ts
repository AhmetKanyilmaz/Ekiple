import {
  timesheetSummarySchema,
  type TimesheetReport,
  Database,
  type LeaveType,
  type ReportQuery,
  type ReportRow,
  type TimesheetSummary,
} from "@workforce/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";

import { ApiProblem } from "../api/problem";

import { istanbulDayBounds, validateReportRange } from "./range";

type Session = Database["public"]["Tables"]["attendance_sessions"]["Row"];
type Shift = Database["public"]["Tables"]["shift_assignments"]["Row"];
type Leave = Database["public"]["Tables"]["leave_requests"]["Row"];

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
  let leavesQuery = supabase
    .from("leave_requests")
    .select("*")
    .eq("status", "APPROVED")
    .lte("start_date", query.to)
    .gte("end_date", query.from);
  if (query.branchId) leavesQuery = leavesQuery.eq("branch_id", query.branchId);
  if (query.employeeId)
    leavesQuery = leavesQuery.eq("employee_id", query.employeeId);
  const [
    sessionsResult,
    shiftsResult,
    employeesResult,
    branchesResult,
    leavesResult,
  ] = await Promise.all([
    sessionsQuery,
    shiftsQuery,
    supabase.from("employees").select("id, full_name, employee_number"),
    supabase.from("branches").select("id, name"),
    leavesQuery,
  ]);
  if (
    sessionsResult.error ||
    shiftsResult.error ||
    employeesResult.error ||
    branchesResult.error ||
    leavesResult.error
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
    .map((shift) =>
      shiftToAbsenceRow(
        shift,
        employeeMap,
        branchMap,
        leaveForDate(
          leavesResult.data,
          shift.employee_id,
          shift.planned_local_date,
        ),
      ),
    );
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
    outcome: classifySessionOutcome(session),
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
    leaveType: null,
  };
}

export function classifySessionOutcome(
  session: Pick<Session, "state" | "potential_missing_checkout">,
): ReportRow["outcome"] {
  return session.state === "MISSING_CHECKOUT" ||
    session.potential_missing_checkout
    ? "MISSING_CHECKOUT"
    : "ATTENDED";
}

function shiftToAbsenceRow(
  shift: Shift,
  employees: Map<
    string,
    { id: string; full_name: string; employee_number: string }
  >,
  branches: Map<string, string>,
  leave?: Leave,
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
    outcome: shift.absence_excused_at || leave ? "EXCUSED_ABSENCE" : "NO_SHOW",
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
    leaveType: leave?.leave_type ?? null,
  };
}

type TimesheetReportDependencies = {
  buildLive: typeof buildLiveTimesheetSummary;
};

export async function buildTimesheetReport(
  supabase: SupabaseClient<Database>,
  query: Pick<ReportQuery, "from" | "to" | "branchId" | "employeeId">,
  dependencies: TimesheetReportDependencies = {
    buildLive: buildLiveTimesheetSummary,
  },
): Promise<TimesheetReport> {
  validateReportRange(query.from, query.to);
  if (!query.branchId || !isFullCalendarMonth(query.from, query.to)) {
    return {
      source: "LIVE",
      period: null,
      rows: await dependencies.buildLive(supabase, query),
    };
  }

  const period = await supabase
    .from("timesheet_periods")
    .select("id, current_version, closed_at")
    .eq("branch_id", query.branchId)
    .eq("period_month", query.from)
    .eq("status", "CLOSED")
    .maybeSingle();
  if (period.error) throw new ApiProblem("INTERNAL_ERROR", 500);
  if (!period.data?.closed_at) {
    return {
      source: "LIVE",
      period: null,
      rows: await dependencies.buildLive(supabase, query),
    };
  }

  const snapshots = await supabase
    .from("timesheet_snapshots")
    .select("employee_id, summary")
    .eq("period_id", period.data.id)
    .eq("version", period.data.current_version);
  if (snapshots.error) throw new ApiProblem("INTERNAL_ERROR", 500);
  const rows = snapshots.data
    .filter(
      (item) => !query.employeeId || item.employee_id === query.employeeId,
    )
    .map((item) => {
      const parsed = timesheetSummarySchema.safeParse(item.summary);
      if (!parsed.success) throw new ApiProblem("INTERNAL_ERROR", 500);
      return parsed.data;
    })
    .sort((a, b) => a.employeeName.localeCompare(b.employeeName, "tr"));
  return {
    source: "SNAPSHOT",
    period: {
      id: period.data.id,
      version: period.data.current_version,
      closedAt: period.data.closed_at,
    },
    rows,
  };
}

export async function buildTimesheetSummary(
  supabase: SupabaseClient<Database>,
  query: Pick<ReportQuery, "from" | "to" | "branchId" | "employeeId">,
): Promise<TimesheetSummary[]> {
  return (await buildTimesheetReport(supabase, query)).rows;
}

async function buildLiveTimesheetSummary(
  supabase: SupabaseClient<Database>,
  query: Pick<ReportQuery, "from" | "to" | "branchId" | "employeeId">,
): Promise<TimesheetSummary[]> {
  validateReportRange(query.from, query.to);
  const bounds = istanbulDayBounds(query.from, query.to);
  let sessionsQuery = supabase
    .from("attendance_sessions")
    .select("*")
    .gte("check_in_at", bounds.fromTimestamp)
    .lt("check_in_at", bounds.toTimestampExclusive);
  let shiftsQuery = supabase
    .from("shift_assignments")
    .select("*")
    .eq("status", "SCHEDULED")
    .gte("planned_local_date", query.from)
    .lte("planned_local_date", query.to);
  let leavesQuery = supabase
    .from("leave_requests")
    .select("*")
    .eq("status", "APPROVED")
    .lte("start_date", query.to)
    .gte("end_date", query.from);
  if (query.branchId) {
    sessionsQuery = sessionsQuery.eq("branch_id", query.branchId);
    shiftsQuery = shiftsQuery.eq("branch_id", query.branchId);
    leavesQuery = leavesQuery.eq("branch_id", query.branchId);
  }
  if (query.employeeId) {
    sessionsQuery = sessionsQuery.eq("employee_id", query.employeeId);
    shiftsQuery = shiftsQuery.eq("employee_id", query.employeeId);
    leavesQuery = leavesQuery.eq("employee_id", query.employeeId);
  }

  const [sessions, shifts, leaves, employees, balances] = await Promise.all([
    sessionsQuery,
    shiftsQuery,
    leavesQuery,
    supabase.from("employees").select("id, full_name, employee_number"),
    supabase
      .from("leave_balance_transactions")
      .select("employee_id, leave_type, amount_days"),
  ]);
  if (
    sessions.error ||
    shifts.error ||
    leaves.error ||
    employees.error ||
    balances.error
  )
    throw new ApiProblem("INTERNAL_ERROR", 500);

  const activityEmployeeIds = new Set([
    ...sessions.data.map((item) => item.employee_id),
    ...shifts.data.map((item) => item.employee_id),
    ...leaves.data.map((item) => item.employee_id),
  ]);
  const selectedEmployees = employees.data.filter(
    (employee) =>
      (!query.employeeId || employee.id === query.employeeId) &&
      (!query.branchId || activityEmployeeIds.has(employee.id)),
  );
  const sessionShiftIds = new Set(
    sessions.data.flatMap((item) =>
      item.shift_assignment_id ? [item.shift_assignment_id] : [],
    ),
  );
  const now = Date.now();

  return selectedEmployees
    .map((employee) => {
      const ownSessions = sessions.data.filter(
        (item) => item.employee_id === employee.id,
      );
      const ownShifts = shifts.data.filter(
        (item) => item.employee_id === employee.id,
      );
      const ownLeaves = leaves.data.filter(
        (item) => item.employee_id === employee.id,
      );
      const attendedDates = new Set(
        ownSessions.map((item) => localDate(item.check_in_at)),
      );
      const scheduledDates = new Set(
        ownShifts.map((item) => item.planned_local_date),
      );
      const leaveDays = {
        annual: 0,
        sick: 0,
        unpaid: 0,
        excuse: 0,
        other: 0,
      };
      for (const leave of ownLeaves) {
        leaveDays[leaveTypeKey(leave.leave_type)] += overlapDays(
          leave,
          query.from,
          query.to,
        );
      }
      const noShowDays = new Set(
        ownShifts
          .filter(
            (shift) =>
              !sessionShiftIds.has(shift.id) &&
              !shift.absence_excused_at &&
              !leaveForDate(ownLeaves, employee.id, shift.planned_local_date) &&
              new Date(shift.planned_end_at).getTime() < now,
          )
          .map((item) => item.planned_local_date),
      ).size;
      const annualBalance = balances.data
        .filter(
          (item) =>
            item.employee_id === employee.id && item.leave_type === "ANNUAL",
        )
        .reduce((sum, item) => sum + item.amount_days, 0);
      return {
        employeeId: employee.id,
        employeeName: employee.full_name,
        employeeNumber: employee.employee_number,
        workedSeconds: ownSessions.reduce(
          (sum, item) => sum + (item.net_work_seconds ?? 0),
          0,
        ),
        breakSeconds: ownSessions.reduce(
          (sum, item) => sum + item.total_break_seconds,
          0,
        ),
        scheduledSeconds: ownShifts.reduce(
          (sum, item) =>
            sum +
            Math.max(
              0,
              Math.round(
                (new Date(item.planned_end_at).getTime() -
                  new Date(item.planned_start_at).getTime()) /
                  1000,
              ),
            ),
          0,
        ),
        attendedDays: attendedDates.size,
        scheduledDays: scheduledDates.size,
        noShowDays,
        missingCheckoutCount: ownSessions.filter(
          (item) => item.state === "MISSING_CHECKOUT",
        ).length,
        lateCount: ownSessions.filter(
          (item) => (item.late_beyond_tolerance_seconds ?? 0) > 0,
        ).length,
        leaveDays,
        annualLeaveBalanceDays: annualBalance,
      } satisfies TimesheetSummary;
    })
    .sort((a, b) => a.employeeName.localeCompare(b.employeeName, "tr"));
}

function isFullCalendarMonth(from: string, to: string) {
  if (!from.endsWith("-01")) return false;
  const [year, month] = from.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  return to === lastDay;
}

function leaveForDate(leaves: Leave[], employeeId: string, date: string) {
  return leaves.find(
    (leave) =>
      leave.employee_id === employeeId &&
      leave.start_date <= date &&
      leave.end_date >= date,
  );
}

function leaveTypeKey(type: LeaveType) {
  return type === "ANNUAL"
    ? "annual"
    : type === "SICK"
      ? "sick"
      : type === "UNPAID"
        ? "unpaid"
        : type === "EXCUSE"
          ? "excuse"
          : "other";
}

function overlapDays(leave: Leave, from: string, to: string) {
  if (leave.portion !== "FULL_DAY") return 0.5;
  const start = new Date(
    `${leave.start_date > from ? leave.start_date : from}T00:00:00Z`,
  );
  const end = new Date(
    `${leave.end_date < to ? leave.end_date : to}T00:00:00Z`,
  );
  return Math.max(
    0,
    Math.round((end.getTime() - start.getTime()) / 86400000) + 1,
  );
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
