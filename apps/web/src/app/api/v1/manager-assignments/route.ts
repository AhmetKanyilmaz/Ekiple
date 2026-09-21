import {
  createManagerBranchAssignmentSchema,
  type ManagerBranchAssignment,
} from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { requireRole } from "@/lib/auth/role";
import { mapWorkforceCommandError } from "@/lib/workforce/employee";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    requireRole(authorizationContext.membership.role, ["OWNER", "MANAGER"]);

    const assignmentsResult = await supabase
      .from("manager_branch_assignments")
      .select("id, manager_membership_id, branch_id, start_date, end_date")
      .order("start_date", { ascending: false });
    if (assignmentsResult.error) throw new ApiProblem("INTERNAL_ERROR", 500);

    const [employeesResult, branchesResult] = await Promise.all([
      supabase.from("employees").select("id, membership_id, full_name"),
      supabase.from("branches").select("id, name"),
    ]);
    if (employeesResult.error || branchesResult.error) {
      throw new ApiProblem("INTERNAL_ERROR", 500);
    }

    const employeeByMembership = new Map(
      employeesResult.data
        .filter((employee) => employee.membership_id)
        .map((employee) => [employee.membership_id, employee]),
    );
    const branchNames = new Map(
      branchesResult.data.map((branch) => [branch.id, branch.name]),
    );
    const assignments: ManagerBranchAssignment[] = assignmentsResult.data
      .map((assignment) => {
        const employee = employeeByMembership.get(
          assignment.manager_membership_id,
        );
        if (!employee) return null;
        return {
          id: assignment.id,
          managerEmployeeId: employee.id,
          managerName: employee.full_name,
          branchId: assignment.branch_id,
          branchName:
            branchNames.get(assignment.branch_id) ?? "Erişilemeyen şube",
          startDate: assignment.start_date,
          endDate: assignment.end_date,
        };
      })
      .filter((item): item is ManagerBranchAssignment => item !== null);

    return successResponse(assignments, requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const input = await parseJsonBody(
      request,
      createManagerBranchAssignmentSchema,
    );
    const { supabase, user, authorizationContext } =
      await loadAuthorizationRequest(request);
    requireRole(authorizationContext.membership.role, ["OWNER"]);

    const { data: manager, error: managerError } = await supabase
      .from("employees")
      .select("membership_id")
      .eq("id", input.managerEmployeeId)
      .maybeSingle();
    if (managerError) throw new ApiProblem("INTERNAL_ERROR", 500);
    if (!manager?.membership_id) throw new ApiProblem("INVALID_REQUEST", 400);

    const { error } = await supabase.from("manager_branch_assignments").insert({
      organization_id: authorizationContext.organization.id,
      manager_membership_id: manager.membership_id,
      branch_id: input.branchId,
      start_date: input.startDate,
      end_date: input.endDate ?? null,
      created_by: user.id,
      ended_by: input.endDate ? user.id : null,
    });
    if (error) throw mapWorkforceCommandError(error);

    return successResponse({ assigned: true }, requestId, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
