import type { CorrectionRequest, Database } from "@workforce/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";

import { ApiProblem } from "../api/problem";
import { loadAllPages } from "../supabase/load-all";

export async function listCorrectionRequests(
  supabase: SupabaseClient<Database>,
  status?: Database["public"]["Enums"]["correction_request_status"],
): Promise<CorrectionRequest[]> {
  const requests = await loadAllPages((from, to) => {
    let query = supabase
      .from("correction_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });
    if (status) query = query.eq("status", status);
    return query.range(from, to);
  });
  if (requests.error) throw new ApiProblem("INTERNAL_ERROR", 500);
  if (!requests.data.length) return [];

  const employeeIds = [
    ...new Set(requests.data.map((item) => item.employee_id)),
  ];
  const sessionIds = requests.data.flatMap((item) =>
    item.attendance_session_id ? [item.attendance_session_id] : [],
  );
  const shiftIds = requests.data.flatMap((item) =>
    item.shift_assignment_id ? [item.shift_assignment_id] : [],
  );
  const [employees, sessions, shifts, branches] = await Promise.all([
    supabase.from("employees").select("id, full_name").in("id", employeeIds),
    sessionIds.length
      ? supabase
          .from("attendance_sessions")
          .select("id, branch_id")
          .in("id", sessionIds)
      : Promise.resolve({ data: [], error: null }),
    shiftIds.length
      ? supabase
          .from("shift_assignments")
          .select("id, branch_id")
          .in("id", shiftIds)
      : Promise.resolve({ data: [], error: null }),
    supabase.from("branches").select("id, name"),
  ]);
  if (employees.error || sessions.error || shifts.error || branches.error)
    throw new ApiProblem("INTERNAL_ERROR", 500);
  const employeeNames = new Map(
    employees.data.map((item) => [item.id, item.full_name]),
  );
  const branchBySession = new Map(
    sessions.data.map((item) => [item.id, item.branch_id]),
  );
  const branchByShift = new Map(
    shifts.data.map((item) => [item.id, item.branch_id]),
  );
  const branchNames = new Map(
    branches.data.map((item) => [item.id, item.name]),
  );

  return requests.data.map((item) => {
    const branchId = item.attendance_session_id
      ? branchBySession.get(item.attendance_session_id)
      : item.shift_assignment_id
        ? branchByShift.get(item.shift_assignment_id)
        : undefined;
    if (!branchId) throw new ApiProblem("INTERNAL_ERROR", 500);
    return {
      id: item.id,
      employeeId: item.employee_id,
      employeeName:
        employeeNames.get(item.employee_id) ?? "Erişilemeyen çalışan",
      requestType: item.request_type,
      attendanceSessionId: item.attendance_session_id,
      shiftAssignmentId: item.shift_assignment_id,
      branchId,
      branchName: branchNames.get(branchId) ?? "Erişilemeyen şube",
      requestedCheckInAt: item.requested_check_in_at,
      requestedCheckOutAt: item.requested_check_out_at,
      reason: item.reason,
      status: item.status,
      reviewComment: item.review_comment,
      selfCorrectionReason: item.self_correction_reason,
      createdAt: item.created_at,
      reviewedAt: item.reviewed_at,
    };
  });
}

export function mapCorrectionError(error: { code?: string; message?: string }) {
  if (error.code === "P0001" && error.message?.includes("PERIOD_CLOSED"))
    return new ApiProblem("PERIOD_CLOSED", 409);
  if (error.code === "42501") return new ApiProblem("FORBIDDEN", 403);
  if (error.code === "P0002") return new ApiProblem("NOT_FOUND", 404);
  if (["22023", "23514", "23505"].includes(error.code ?? ""))
    return new ApiProblem("CONFLICT", 409);
  return new ApiProblem("INTERNAL_ERROR", 500);
}
