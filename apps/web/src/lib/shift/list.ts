import type {
  Database,
  ShiftAssignment,
  ShiftTemplate,
} from "@workforce/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";

import { ApiProblem } from "@/lib/api/problem";

import { toShiftAssignment, toShiftTemplate } from "./mappers";

export async function listShiftTemplates(
  supabase: SupabaseClient<Database>,
): Promise<ShiftTemplate[]> {
  const [templates, branches] = await Promise.all([
    supabase.from("shift_templates").select("*").order("name"),
    supabase.from("branches").select("id, name"),
  ]);
  if (templates.error || branches.error)
    throw new ApiProblem("INTERNAL_ERROR", 500);
  const branchNames = new Map(
    branches.data.map((branch) => [branch.id, branch.name]),
  );
  return templates.data.map((template) =>
    toShiftTemplate(
      template,
      template.branch_id ? (branchNames.get(template.branch_id) ?? null) : null,
    ),
  );
}

export async function listShiftAssignments(
  supabase: SupabaseClient<Database>,
  from: string,
  to: string,
  branchId?: string,
): Promise<ShiftAssignment[]> {
  let query = supabase
    .from("shift_assignments")
    .select("*")
    .gte("planned_local_date", from)
    .lte("planned_local_date", to)
    .order("planned_start_at");
  if (branchId) query = query.eq("branch_id", branchId);
  const shifts = await query;
  if (shifts.error) throw new ApiProblem("INTERNAL_ERROR", 500);
  if (shifts.data.length === 0) return [];

  const [employees, branches] = await Promise.all([
    supabase
      .from("employees")
      .select("id, full_name")
      .in(
        "id",
        Array.from(new Set(shifts.data.map((shift) => shift.employee_id))),
      ),
    supabase.from("branches").select("id, name"),
  ]);
  if (employees.error || branches.error)
    throw new ApiProblem("INTERNAL_ERROR", 500);
  const employeeNames = new Map(
    employees.data.map((employee) => [employee.id, employee.full_name]),
  );
  const branchNames = new Map(
    branches.data.map((branch) => [branch.id, branch.name]),
  );
  return shifts.data.map((shift) =>
    toShiftAssignment(
      shift,
      employeeNames.get(shift.employee_id) ?? "Erişilemeyen çalışan",
      branchNames.get(shift.branch_id) ?? "Erişilemeyen şube",
    ),
  );
}
