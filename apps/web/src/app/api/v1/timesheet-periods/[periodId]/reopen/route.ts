import { reopenTimesheetPeriodSchema } from "@workforce/contracts";
import { z } from "zod";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { reopenTimesheetPeriod } from "@/lib/timesheet/service";

const reopenBodySchema = z.object({ reason: z.string() }).strict();

export async function POST(
  request: Request,
  context: { params: Promise<{ periodId: string }> },
) {
  const requestId = resolveRequestId(request.headers);
  try {
    const [params, body] = await Promise.all([
      context.params,
      parseJsonBody(request, reopenBodySchema),
    ]);
    const input = reopenTimesheetPeriodSchema.safeParse({
      periodId: params.periodId,
      reason: body.reason,
    });
    if (!input.success) throw new ApiProblem("INVALID_REQUEST", 400);
    const { supabase } = await loadAuthorizationRequest(request);
    await reopenTimesheetPeriod(supabase, input.data);
    return successResponse({ id: input.data.periodId }, requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
