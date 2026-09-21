import { employeeIdSchema, updateEmployeeSchema } from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { requireRole } from "@/lib/auth/role";
import {
  getEmployee,
  mapWorkforceCommandError,
} from "@/lib/workforce/employee";

type RouteContext = { params: Promise<{ employeeId: string }> };
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: RouteContext) {
  const requestId = resolveRequestId(request.headers);
  try {
    const employeeId = parseEmployeeId((await params).employeeId);
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    requireRole(authorizationContext.membership.role, ["OWNER", "MANAGER"]);
    const employee = await getEmployee(
      supabase,
      employeeId,
      authorizationContext.membership.role === "OWNER",
    );
    return successResponse(employee, requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const requestId = resolveRequestId(request.headers);
  try {
    const employeeId = parseEmployeeId((await params).employeeId);
    const input = await parseJsonBody(request, updateEmployeeSchema);
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    requireRole(authorizationContext.membership.role, ["OWNER", "MANAGER"]);
    const existing = await getEmployee(
      supabase,
      employeeId,
      authorizationContext.membership.role === "OWNER",
    );

    const hasProfileUpdate = [
      input.fullName,
      input.employeeNumber,
      input.email,
      input.phone,
      input.jobTitle,
    ].some((value) => value !== undefined);

    if (hasProfileUpdate) {
      if (!existing.email) throw new ApiProblem("FORBIDDEN", 403);
      const { error } = await supabase.rpc("update_employee_profile", {
        p_employee_id: employeeId,
        p_full_name: input.fullName ?? existing.fullName,
        p_employee_number: input.employeeNumber ?? existing.employeeNumber,
        p_email: input.email ?? existing.email,
        p_phone:
          input.phone !== undefined
            ? (input.phone ?? "")
            : (existing.phone ?? ""),
        p_job_title:
          input.jobTitle !== undefined
            ? (input.jobTitle ?? "")
            : (existing.jobTitle ?? ""),
      });
      if (error) throw mapWorkforceCommandError(error);
    }

    if (input.isActive !== undefined) {
      const { error } = await supabase.rpc("set_employee_active", {
        p_employee_id: employeeId,
        p_is_active: input.isActive,
      });
      if (error) throw mapWorkforceCommandError(error);
    }

    const updated = await getEmployee(
      supabase,
      employeeId,
      authorizationContext.membership.role === "OWNER",
    );
    return successResponse(updated, requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

function parseEmployeeId(value: string) {
  const result = employeeIdSchema.safeParse(value);
  if (!result.success) throw new ApiProblem("NOT_FOUND", 404);
  return result.data;
}
