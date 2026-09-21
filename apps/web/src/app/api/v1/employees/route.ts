import { createEmployeeSchema } from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { requireRole } from "@/lib/auth/role";
import {
  getEmployee,
  listEmployees,
  mapWorkforceCommandError,
} from "@/lib/workforce/employee";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    requireRole(authorizationContext.membership.role, ["OWNER", "MANAGER"]);
    const employees = await listEmployees(
      supabase,
      authorizationContext.membership.role === "OWNER",
    );
    return successResponse(employees, requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const input = await parseJsonBody(request, createEmployeeSchema);
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    requireRole(authorizationContext.membership.role, ["OWNER", "MANAGER"]);

    const { data: employeeId, error } = await supabase.rpc("create_employee", {
      p_branch_id: input.primaryBranchId,
      p_full_name: input.fullName,
      p_employee_number: input.employeeNumber,
      p_email: input.email,
      p_phone: input.phone ?? "",
      p_job_title: input.jobTitle ?? "",
      p_employment_start_date: input.employmentStartDate,
    });

    if (error) throw mapWorkforceCommandError(error);
    if (!employeeId) throw new ApiProblem("INTERNAL_ERROR", 500);

    const employee = await getEmployee(
      supabase,
      employeeId,
      authorizationContext.membership.role === "OWNER",
    );
    return successResponse(employee, requestId, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
