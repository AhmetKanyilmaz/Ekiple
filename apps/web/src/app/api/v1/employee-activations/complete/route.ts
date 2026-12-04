import { completeEmployeeActivationSchema } from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { assertDemoOperationAllowed } from "@/lib/demo/policy";
import { enforceRateLimit, requestNetworkKey } from "@/lib/qr/rate-limit";
import {
  createOpaqueToken,
  hashOpaqueToken,
} from "@/lib/security/opaque-token";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const requestId = resolveRequestId(request.headers);

  try {
    const input = await parseJsonBody(
      request,
      completeEmployeeActivationSchema,
    );
    const admin = createAdminClient();
    const networkKey = requestNetworkKey(request);
    const tokenHash = hashOpaqueToken(input.token);

    await enforceRateLimit(admin, `employee-activation:${networkKey}`, 30, 60);
    await enforceRateLimit(
      admin,
      `employee-activation-token:${networkKey}:${tokenHash.slice(0, 16)}`,
      5,
      300,
    );

    const now = new Date();
    const staleClaim = new Date(now.getTime() - 5 * 60 * 1_000).toISOString();
    const claimHash = hashOpaqueToken(createOpaqueToken());

    const { data: activation, error: claimError } = await admin
      .from("employee_activation_tokens")
      .update({ claimed_at: now.toISOString(), claim_hash: claimHash })
      .eq("token_hash", tokenHash)
      .is("used_at", null)
      .is("revoked_at", null)
      .gt("expires_at", now.toISOString())
      .or(`claimed_at.is.null,claimed_at.lt.${staleClaim}`)
      .select("id, employee_id, user_id")
      .maybeSingle();

    if (claimError || !activation) {
      throw new ApiProblem("ACTIVATION_INVALID", 400);
    }

    const releaseClaim = async () => {
      await admin
        .from("employee_activation_tokens")
        .update({ claimed_at: null, claim_hash: null })
        .eq("id", activation.id)
        .eq("claim_hash", claimHash)
        .is("used_at", null);
    };

    try {
      assertDemoOperationAllowed("owner.credentials", {
        targetUserId: activation.user_id,
      });
    } catch (error) {
      await releaseClaim();
      throw error;
    }

    const { data: employee, error: employeeError } = await admin
      .from("employees")
      .select("status, membership_id")
      .eq("id", activation.employee_id)
      .maybeSingle();

    if (
      employeeError ||
      !employee?.membership_id ||
      employee.status !== "ACTIVE"
    ) {
      await releaseClaim();
      throw new ApiProblem("ACTIVATION_INVALID", 400);
    }

    const { data: membership, error: membershipError } = await admin
      .from("organization_memberships")
      .select("status, user_id")
      .eq("id", employee.membership_id)
      .maybeSingle();

    if (
      membershipError ||
      !membership ||
      membership.status !== "INVITED" ||
      membership.user_id !== activation.user_id
    ) {
      await releaseClaim();
      throw new ApiProblem("ACTIVATION_INVALID", 400);
    }

    const { data: updated, error: updateError } =
      await admin.auth.admin.updateUserById(activation.user_id, {
        password: input.password,
        email_confirm: true,
      });

    if (updateError || !updated.user.email) {
      await releaseClaim();
      throw new ApiProblem("INVALID_REQUEST", 400);
    }

    const { error: consumeError } = await admin
      .from("employee_activation_tokens")
      .update({
        used_at: new Date().toISOString(),
        claimed_at: null,
        claim_hash: null,
      })
      .eq("id", activation.id)
      .eq("claim_hash", claimHash)
      .is("used_at", null);

    if (consumeError) {
      console.error("Activation token consumption audit failed", {
        requestId,
        activationId: activation.id,
      });
    }

    return successResponse({ email: updated.user.email }, requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
