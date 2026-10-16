import { closeTimesheetPeriodSchema } from "@workforce/contracts";
import { z } from "zod";

import { ApiProblem } from "@/lib/api/problem";
import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import {
  listTimesheetPeriods,
  previewTimesheetClosure,
} from "@/lib/timesheet/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const search = new URL(request.url).searchParams;
    const branchId = search.get("branchId");
    const periodMonth = search.get("periodMonth");
    const { supabase } = await loadAuthorizationRequest(request);
    if (periodMonth) {
      const input = closeTimesheetPeriodSchema.safeParse({
        branchId,
        periodMonth,
      });
      if (!input.success) throw new ApiProblem("INVALID_REQUEST", 400);
      return successResponse(
        await previewTimesheetClosure(supabase, input.data),
        requestId,
      );
    }
    const parsedBranchId = branchId
      ? z.string().uuid().safeParse(branchId)
      : null;
    if (parsedBranchId && !parsedBranchId.success)
      throw new ApiProblem("INVALID_REQUEST", 400);
    return successResponse(
      await listTimesheetPeriods(supabase, parsedBranchId?.data),
      requestId,
    );
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
