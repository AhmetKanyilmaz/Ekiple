import {
  employeeActivationQrPayloadSchema,
  employeeIdSchema,
  inviteEmployeeSchema,
} from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { requireRole } from "@/lib/auth/role";
import { getDemoPolicy } from "@/lib/demo/policy";
import {
  createOpaqueToken,
  hashOpaqueToken,
} from "@/lib/security/opaque-token";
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
    if (!employee.email || employee.status !== "ACTIVE") {
      throw new ApiProblem("FORBIDDEN", 403);
    }
    if (employee.membership?.status === "ACTIVE") {
      throw new ApiProblem("CONFLICT", 409);
    }
    if (employee.membership && employee.membership.role !== input.role) {
      throw new ApiProblem("CONFLICT", 409);
    }

    const demo = getDemoPolicy();
    if (demo.enabled && !employee.email.toLowerCase().endsWith(".invalid")) {
      throw new ApiProblem("FORBIDDEN", 403);
    }
    const admin = createAdminClient();

    if (!employee.membership) {
      const { data: created, error: createError } =
        await admin.auth.admin.createUser({
          email: employee.email,
          email_confirm: false,
          user_metadata: { display_name: employee.fullName },
          ...(demo.enabled
            ? {
                app_metadata: {
                  demo_managed: true,
                  demo_organization_id: authorizationContext.organization.id,
                },
              }
            : {}),
        });

      if (createError || !created.user) {
        throw new ApiProblem("CONFLICT", 409);
      }

      const { error: linkError } = await supabase.rpc(
        "link_employee_invitation",
        {
          p_employee_id: parsedId.data,
          p_user_id: created.user.id,
          p_role: input.role,
        },
      );

      if (linkError) {
        await admin.auth.admin.deleteUser(created.user.id);
        throw mapWorkforceCommandError(linkError);
      }
    }

    const token = createOpaqueToken();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1_000).toISOString();
    const { error: activationError } = await supabase.rpc(
      "issue_employee_activation",
      {
        p_employee_id: parsedId.data,
        p_token_hash: hashOpaqueToken(token),
        p_expires_at: expiresAt,
      },
    );

    if (activationError) {
      throw mapWorkforceCommandError(activationError);
    }

    const qrPayload = employeeActivationQrPayloadSchema.parse({
      type: "WORKFORCE_EMPLOYEE_ACTIVATION",
      version: 1,
      token,
    });

    return successResponse(
      {
        employeeId: employee.id,
        employeeName: employee.fullName,
        email: employee.email,
        expiresAt,
        qrPayload: JSON.stringify(qrPayload),
      },
      requestId,
      201,
    );
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
