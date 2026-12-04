import { employeeIdSchema, inviteEmployeeSchema } from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { requireRole } from "@/lib/auth/role";
import { assertDemoOperationAllowed } from "@/lib/demo/policy";
import { getServerEnvironment } from "@/lib/env/server";
import { createAdminClient } from "@/lib/supabase/admin";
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
    const input = await parseJsonBody(request, inviteEmployeeSchema);
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    requireRole(authorizationContext.membership.role, ["OWNER", "MANAGER"]);

    if (input.role === "MANAGER") {
      requireRole(authorizationContext.membership.role, ["OWNER"]);
    }

    const employee = await getEmployee(
      supabase,
      parsedId.data,
      authorizationContext.membership.role === "OWNER",
    );
    if (!employee.email) throw new ApiProblem("FORBIDDEN", 403);
    if (employee.membership) throw new ApiProblem("CONFLICT", 409);

    assertDemoOperationAllowed("invite.deliver");

    const admin = createAdminClient();
    const { APP_URL } = getServerEnvironment();
    const { data: invitation, error: invitationError } =
      await admin.auth.admin.inviteUserByEmail(employee.email, {
        data: { display_name: employee.fullName },
        redirectTo: `${APP_URL}/invite`,
      });

    if (invitationError || !invitation.user) {
      throw new ApiProblem(
        invitationError?.status === 429 ? "CONFLICT" : "INVALID_REQUEST",
        invitationError?.status === 429 ? 429 : 400,
      );
    }

    const { error: linkError } = await supabase.rpc(
      "link_employee_invitation",
      {
        p_employee_id: parsedId.data,
        p_user_id: invitation.user.id,
        p_role: input.role,
      },
    );

    if (linkError) {
      await admin.auth.admin.deleteUser(invitation.user.id);
      throw mapWorkforceCommandError(linkError);
    }

    return successResponse({ invited: true }, requestId, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
