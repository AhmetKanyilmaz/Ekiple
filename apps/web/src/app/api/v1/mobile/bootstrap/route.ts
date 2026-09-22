import { resolveRequestId } from "@/lib/api/request-id";
import { handleRouteError, successResponse } from "@/lib/api/response";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = resolveRequestId(request.headers);
  try {
    const { supabase, authorizationContext } =
      await loadAuthorizationRequest(request);
    const { data, error } = await supabase
      .from("employees")
      .select("id, full_name, employee_number, job_title, status")
      .eq("membership_id", authorizationContext.membership.id)
      .maybeSingle();
    if (error) throw error;
    return successResponse(
      {
        employee: data
          ? {
              id: data.id,
              fullName: data.full_name,
              employeeNumber: data.employee_number,
              jobTitle: data.job_title,
              status: data.status,
            }
          : null,
      },
      requestId,
    );
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
