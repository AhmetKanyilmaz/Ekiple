import type {
  Database,
  Employee,
  EmployeeBranchAssignment,
} from "@workforce/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";

import { ApiProblem } from "../api/problem";

type AssignmentRow =
  Database["public"]["Tables"]["employee_branch_assignments"]["Row"];
type MembershipRow =
  Database["public"]["Tables"]["organization_memberships"]["Row"];

export async function listEmployees(
  supabase: SupabaseClient<Database>,
  includeMemberships: boolean,
): Promise<Employee[]> {
  const employeeResult = await supabase
    .from("employees")
    .select(
      "id, membership_id, full_name, employee_number, job_title, employment_start_date, status, created_at, updated_at",
    )
    .order("status")
    .order("full_name");

  if (employeeResult.error) throw new ApiProblem("INTERNAL_ERROR", 500);
  if (employeeResult.data.length === 0) return [];

  const employeeIds = employeeResult.data.map((employee) => employee.id);
  const membershipIds = employeeResult.data
    .map((employee) => employee.membership_id)
    .filter((id): id is string => Boolean(id));

  const [detailsResult, assignmentsResult, branchesResult, membershipsResult] =
    await Promise.all([
      supabase
        .from("employee_private_details")
        .select("employee_id, email, phone")
        .in("employee_id", employeeIds),
      supabase
        .from("employee_branch_assignments")
        .select(
          "id, employee_id, branch_id, assignment_type, start_date, end_date",
        )
        .in("employee_id", employeeIds)
        .order("start_date", { ascending: false }),
      supabase.from("branches").select("id, name"),
      includeMemberships && membershipIds.length > 0
        ? supabase
            .from("organization_memberships")
            .select("id, role, status")
            .in("id", membershipIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

  if (
    detailsResult.error ||
    assignmentsResult.error ||
    branchesResult.error ||
    membershipsResult.error
  ) {
    throw new ApiProblem("INTERNAL_ERROR", 500);
  }

  const detailsByEmployee = new Map(
    detailsResult.data.map((details) => [details.employee_id, details]),
  );
  const branchNames = new Map(
    branchesResult.data.map((branch) => [branch.id, branch.name]),
  );
  const memberships = new Map(
    (
      membershipsResult.data as Pick<MembershipRow, "id" | "role" | "status">[]
    ).map((membership) => [membership.id, membership]),
  );
  const assignmentsByEmployee = new Map<string, EmployeeBranchAssignment[]>();

  for (const assignment of assignmentsResult.data) {
    const mapped = mapAssignment(assignment, branchNames);
    const current = assignmentsByEmployee.get(assignment.employee_id) ?? [];
    current.push(mapped);
    assignmentsByEmployee.set(assignment.employee_id, current);
  }

  return employeeResult.data.map((employee) => {
    const details = detailsByEmployee.get(employee.id);
    const membership = employee.membership_id
      ? memberships.get(employee.membership_id)
      : undefined;

    return {
      id: employee.id,
      fullName: employee.full_name,
      employeeNumber: employee.employee_number,
      jobTitle: employee.job_title,
      employmentStartDate: employee.employment_start_date,
      status: employee.status,
      email: details?.email ?? null,
      phone: details?.phone ?? null,
      membership:
        membership && membership.role !== "OWNER"
          ? {
              id: membership.id,
              role: membership.role,
              status: membership.status,
            }
          : null,
      assignments: assignmentsByEmployee.get(employee.id) ?? [],
    };
  });
}

export async function getEmployee(
  supabase: SupabaseClient<Database>,
  employeeId: string,
  includeMemberships: boolean,
) {
  const employees = await listEmployees(supabase, includeMemberships);
  const employee = employees.find((item) => item.id === employeeId);
  if (!employee) throw new ApiProblem("NOT_FOUND", 404);
  return employee;
}

function mapAssignment(
  assignment: Pick<
    AssignmentRow,
    | "id"
    | "employee_id"
    | "branch_id"
    | "assignment_type"
    | "start_date"
    | "end_date"
  >,
  branchNames: Map<string, string>,
): EmployeeBranchAssignment {
  return {
    id: assignment.id,
    branchId: assignment.branch_id,
    branchName: branchNames.get(assignment.branch_id) ?? "Erişilemeyen şube",
    type: assignment.assignment_type,
    startDate: assignment.start_date,
    endDate: assignment.end_date,
  };
}

export function mapWorkforceCommandError(error: {
  code?: string;
  message?: string;
}) {
  if (error.code === "P0001" && error.message?.includes("PERIOD_CLOSED"))
    return new ApiProblem("PERIOD_CLOSED", 409);
  if (error.code === "23505" || error.code === "23P01") {
    return new ApiProblem("CONFLICT", 409);
  }
  if (error.code === "42501") return new ApiProblem("FORBIDDEN", 403);
  if (error.code === "P0002") return new ApiProblem("NOT_FOUND", 404);
  if (
    error.code === "23514" &&
    error.message === "shift with attendance cannot be cancelled"
  ) {
    return new ApiProblem("CONFLICT", 409);
  }
  if (error.code === "23514" || error.code === "22007") {
    return new ApiProblem("INVALID_REQUEST", 400);
  }
  return new ApiProblem("INTERNAL_ERROR", 500);
}
