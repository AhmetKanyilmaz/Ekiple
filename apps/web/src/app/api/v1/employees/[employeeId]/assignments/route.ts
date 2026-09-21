import {
  createEmployeeAssignmentSchema,
  employeeIdSchema,
} from "@workforce/contracts";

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

export async function POST(request: Request, { params }: RouteContext) {
  const requestId = resolveRequestId(request.headers);
  try {
    const parsedId = employeeIdSchema.safeParse((await params).employeeId);
    if (!parsedId.success) throw new ApiProblem("NOT_FOUND", 404);
    const input = await parseJsonBody(request, createEmployeeAssignmentSchema);
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    requireRole(authorizationContext.membership.role, ["OWNER", "MANAGER"]);

    const rpcInput = {
      p_employee_id: parsedId.data,
      p_branch_id: input.branchId,
      p_assignment_type: input.type,
      p_start_date: input.startDate,
      ...(input.endDate ? { p_end_date: input.endDate } : {}),
    };
    const { error } = await supabase.rpc("assign_employee_branch", rpcInput);
    if (error) throw mapWorkforceCommandError(error);

    const employee = await getEmployee(
      supabase,
      parsedId.data,
      authorizationContext.membership.role === "OWNER",
    );
    return successResponse(employee, requestId, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
