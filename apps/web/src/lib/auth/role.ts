import type { MembershipRole } from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";

export function requireRole(
  actualRole: MembershipRole,
  allowedRoles: readonly MembershipRole[],
) {
  if (!allowedRoles.includes(actualRole)) {
    throw new ApiProblem("FORBIDDEN", 403);
  }
}
