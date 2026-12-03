import type { Database } from "@workforce/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";

import { listCorrectionRequests } from "../correction/service";
import { listLeaveRequests } from "../leave/service";
import { loadAllPages } from "../supabase/load-all";
import {
  buildOperationItems,
  sortOperationItems,
  type OperationItem,
} from "./items";

export async function loadOperationItems(
  supabase: SupabaseClient<Database>,
  now = new Date(),
): Promise<OperationItem[]> {
  const { start, end } = istanbulDayBounds(now);
  const [
    noShowAlerts,
    missingCheckoutSessions,
    todayAnomalySessions,
    correctionRequests,
    leaveRequests,
    employees,
    branches,
  ] = await Promise.all([
    loadAllPages((from, to) =>
      supabase
        .from("shift_attendance_alerts")
        .select("id, employee_id, branch_id, shift_assignment_id, detected_at")
        .eq("status", "NO_SHOW_PENDING")
        .order("detected_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to),
    ),
    loadAllPages((from, to) =>
      supabase
        .from("attendance_sessions")
        .select(
          "id, employee_id, branch_id, check_in_at, updated_at, potential_missing_checkout, is_unscheduled, shift_branch_mismatch, checkout_branch_mismatch",
        )
        .eq("potential_missing_checkout", true)
        .order("updated_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to),
    ),
    loadAllPages((from, to) =>
      supabase
        .from("attendance_sessions")
        .select(
          "id, employee_id, branch_id, check_in_at, updated_at, potential_missing_checkout, is_unscheduled, shift_branch_mismatch, checkout_branch_mismatch",
        )
        .gte("check_in_at", start)
        .lt("check_in_at", end)
        .or(
          "is_unscheduled.eq.true,shift_branch_mismatch.eq.true,checkout_branch_mismatch.eq.true",
        )
        .order("check_in_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to),
    ),
    listCorrectionRequests(supabase, "PENDING"),
    listLeaveRequests(supabase, "PENDING"),
    supabase.from("employees").select("id, full_name"),
    supabase.from("branches").select("id, name"),
  ]);

  if (
    noShowAlerts.error ||
    missingCheckoutSessions.error ||
    todayAnomalySessions.error ||
    employees.error ||
    branches.error
  ) {
    throw new Error("Operasyon merkezi yüklenemedi");
  }

  const shiftIds = noShowAlerts.data.map((item) => item.shift_assignment_id);
  const shifts = shiftIds.length
    ? await supabase
        .from("shift_assignments")
        .select("id, planned_start_at")
        .in("id", shiftIds)
    : { data: [], error: null };
  if (shifts.error) throw new Error("Operasyon merkezi yüklenemedi");

  const shiftStarts = new Map(
    shifts.data.map((item) => [item.id, item.planned_start_at]),
  );
  const sessionsById = new Map(
    [...missingCheckoutSessions.data, ...todayAnomalySessions.data].map(
      (item) => [item.id, item],
    ),
  );

  return sortOperationItems(
    buildOperationItems({
      noShowAlerts: noShowAlerts.data.map((item) => ({
        id: item.id,
        employeeId: item.employee_id,
        branchId: item.branch_id,
        shiftAssignmentId: item.shift_assignment_id,
        detectedAt: item.detected_at,
        plannedStartAt: shiftStarts.get(item.shift_assignment_id) ?? null,
      })),
      attendanceSessions: [...sessionsById.values()].map((item) => ({
        id: item.id,
        employeeId: item.employee_id,
        branchId: item.branch_id,
        checkInAt: item.check_in_at,
        updatedAt: item.updated_at,
        potentialMissingCheckout: item.potential_missing_checkout,
        isUnscheduled: item.is_unscheduled,
        shiftBranchMismatch: item.shift_branch_mismatch,
        checkoutBranchMismatch: item.checkout_branch_mismatch,
      })),
      correctionRequests: correctionRequests.map((item) => ({
        id: item.id,
        employeeId: item.employeeId,
        employeeName: item.employeeName,
        branchId: item.branchId,
        branchName: item.branchName,
        createdAt: item.createdAt,
        requestType: item.requestType,
      })),
      leaveRequests: leaveRequests.map((item) => ({
        id: item.id,
        employeeId: item.employeeId,
        employeeName: item.employeeName,
        branchId: item.branchId,
        branchName: item.branchName,
        createdAt: item.createdAt,
        leaveType: item.leaveType,
      })),
      employeeNames: new Map(
        employees.data.map((item) => [item.id, item.full_name]),
      ),
      branchNames: new Map(branches.data.map((item) => [item.id, item.name])),
    }),
  );
}

function istanbulDayBounds(now: Date) {
  const localDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const nextDate = new Date(`${localDate}T12:00:00Z`);
  nextDate.setUTCDate(nextDate.getUTCDate() + 1);
  return {
    start: `${localDate}T00:00:00+03:00`,
    end: `${nextDate.toISOString().slice(0, 10)}T00:00:00+03:00`,
  };
}
