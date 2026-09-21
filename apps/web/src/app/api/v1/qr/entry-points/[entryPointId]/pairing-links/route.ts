import { z } from "zod";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { requireRole } from "@/lib/auth/role";
import { getServerEnvironment } from "@/lib/env/server";
import { asCredential, randomSecret, sha256Bytea } from "@/lib/qr/crypto";
import { mapWorkforceCommandError } from "@/lib/workforce/employee";

type RouteContext = { params: Promise<{ entryPointId: string }> };

export async function POST(request: Request, { params }: RouteContext) {
  const requestId = resolveRequestId(request.headers);
  try {
    const id = z
      .string()
      .uuid()
      .safeParse((await params).entryPointId);
    if (!id.success) throw new ApiProblem("NOT_FOUND", 404);
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    requireRole(authorizationContext.membership.role, ["OWNER", "MANAGER"]);
    const secret = randomSecret();
    const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
    const { data: linkId, error } = await supabase.rpc(
      "create_qr_pairing_link",
      {
        p_entry_point_id: id.data,
        p_token_hash: sha256Bytea(secret),
        p_expires_at: expiresAt,
      },
    );
    if (error || !linkId)
      throw error
        ? mapWorkforceCommandError(error)
        : new ApiProblem("INTERNAL_ERROR", 500);
    const { APP_URL } = getServerEnvironment();
    const token = asCredential(linkId, secret);
    return successResponse(
      { url: `${APP_URL}/pair#token=${encodeURIComponent(token)}`, expiresAt },
      requestId,
      201,
    );
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
