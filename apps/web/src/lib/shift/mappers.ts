import {
  shiftPlanSnapshotSchema,
  type Database,
  type ShiftAssignment,
  type ShiftTemplate,
} from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";

type TemplateRow = Database["public"]["Tables"]["shift_templates"]["Row"];
type ShiftRow = Database["public"]["Tables"]["shift_assignments"]["Row"];

export function toShiftTemplate(
  row: TemplateRow,
  branchName: string | null,
): ShiftTemplate {
  return {
    id: row.id,
    branchId: row.branch_id,
    branchName,
    name: row.name,
    startTime: row.start_time.slice(0, 5),
    endTime: row.end_time.slice(0, 5),
    isOvernight: row.is_overnight ?? row.end_time <= row.start_time,
    expectedBreakMinutes: row.expected_break_minutes,
    lateToleranceMinutes: row.late_tolerance_minutes,
    earlyDepartureToleranceMinutes: row.early_departure_tolerance_minutes,
    isActive: row.is_active,
  };
}

export function toShiftAssignment(
  row: ShiftRow,
  employeeName: string,
  branchName: string,
): ShiftAssignment {
  const plan = shiftPlanSnapshotSchema.safeParse(row.plan_snapshot);
  if (!plan.success) throw new ApiProblem("INTERNAL_ERROR", 500);
  return {
    id: row.id,
    employeeId: row.employee_id,
    employeeName,
    branchId: row.branch_id,
    branchName,
    templateId: row.shift_template_id,
    plannedLocalDate: row.planned_local_date,
    plannedStartAt: row.planned_start_at,
    plannedEndAt: row.planned_end_at,
    plan: plan.data,
    status: row.status,
  };
}
