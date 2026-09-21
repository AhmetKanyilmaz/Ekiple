import {
  authorizationContextSchema,
  type AuthorizationContext,
} from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";

import { createAuthenticatedRequestClient } from "./request-client";

export async function loadAuthorizationContext(
  request?: Request,
): Promise<AuthorizationContext> {
  const { authorizationContext } = await loadAuthorizationRequest(request);

  return authorizationContext;
}

export async function loadAuthorizationRequest(request?: Request) {
  const { supabase, user } = await createAuthenticatedRequestClient(request);

  const { data: membership, error: membershipError } = await supabase
    .from("organization_memberships")
    .select("id, organization_id, role, status")
    .eq("user_id", user.id)
    .eq("status", "ACTIVE")
    .maybeSingle();

  if (membershipError) {
    throw new ApiProblem("INTERNAL_ERROR", 500);
  }

  if (!membership) {
    const { data: previousMemberships, error: previousMembershipError } =
      await supabase
        .from("organization_memberships")
        .select("id")
        .eq("user_id", user.id)
        .limit(1);

    if (previousMembershipError) {
      throw new ApiProblem("INTERNAL_ERROR", 500);
    }

    throw new ApiProblem(
      previousMemberships.length > 0
        ? "MEMBERSHIP_INACTIVE"
        : "MEMBERSHIP_NOT_FOUND",
      403,
    );
  }

  const [profileResult, organizationResult] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("organizations")
      .select("id, name, timezone, settings")
      .eq("id", membership.organization_id)
      .maybeSingle(),
  ]);

  if (profileResult.error || organizationResult.error) {
    throw new ApiProblem("INTERNAL_ERROR", 500);
  }

  if (!organizationResult.data) {
    throw new ApiProblem("ORGANIZATION_INACTIVE", 403);
  }

  const result = authorizationContextSchema.safeParse({
    user: {
      id: user.id,
      email: user.email ?? null,
    },
    profile: {
      displayName: profileResult.data?.display_name ?? null,
    },
    membership: {
      id: membership.id,
      role: membership.role,
      status: membership.status,
    },
    organization: {
      id: organizationResult.data.id,
      name: organizationResult.data.name,
      timezone: organizationResult.data.timezone,
      settings: organizationResult.data.settings,
    },
  });

  if (!result.success) {
    throw new ApiProblem("INTERNAL_ERROR", 500);
  }

  return {
    supabase,
    user,
    authorizationContext: result.data,
  };
}
