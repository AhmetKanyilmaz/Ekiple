import type {
  CreateShiftAssignmentInput,
  Database,
} from "@workforce/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";

import { mapWorkforceCommandError } from "@/lib/workforce/employee";

export async function createShift(
  supabase: SupabaseClient<Database>,
  input: CreateShiftAssignmentInput,
) {
  const { data, error } = await supabase.rpc("create_shift_assignment", {
    p_employee_id: input.employeeId,
    p_branch_id: input.branchId,
    p_planned_local_date: input.plannedLocalDate,
    ...(input.templateId ? { p_shift_template_id: input.templateId } : {}),
    ...(input.startTime ? { p_start_time: input.startTime } : {}),
    ...(input.endTime ? { p_end_time: input.endTime } : {}),
    p_expected_break_minutes: input.expectedBreakMinutes,
    p_late_tolerance_minutes: input.lateToleranceMinutes,
    p_early_departure_tolerance_minutes: input.earlyDepartureToleranceMinutes,
    p_create_support_assignment: input.createSupportAssignment,
  });
  if (error) throw mapWorkforceCommandError(error);
  return data;
}
