import { reportQuerySchema } from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError } from "@/lib/api/response";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { requireRole } from "@/lib/auth/role";
import { buildTimesheetReport } from "@/lib/report/service";
import { timesheetToCsv } from "@/lib/report/timesheet-csv";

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
    const report = await buildTimesheetReport(supabase, parsed.data);
    const csv = timesheetToCsv(report.rows);
    return new Response(csv, {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="puantaj-${parsed.data.from}-${parsed.data.to}.csv"`,
        "cache-control": "private, no-store",
        "x-request-id": requestId,
        "x-timesheet-source": report.source,
        ...(report.period
          ? { "x-timesheet-version": String(report.period.version) }
          : {}),
      },
    });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
