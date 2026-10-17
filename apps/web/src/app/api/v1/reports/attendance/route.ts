import { reportQuerySchema } from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { requireRole } from "@/lib/auth/role";
import { buildReport, buildTimesheetReport } from "@/lib/report/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const search = new URL(request.url).searchParams;
    const parsed = reportQuerySchema.safeParse({
      from: search.get("from"),
      to: search.get("to"),
      branchId: search.get("branchId") || undefined,
      employeeId: search.get("employeeId") || undefined,
      outcome: search.get("outcome") || undefined,
    });
    if (!parsed.success) throw new ApiProblem("INVALID_REQUEST", 400);
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    requireRole(authorizationContext.membership.role, ["OWNER", "MANAGER"]);
    const [rows, timesheet] = await Promise.all([
      buildReport(supabase, parsed.data),
      buildTimesheetReport(supabase, parsed.data),
    ]);
    return successResponse({ rows, timesheet }, requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
