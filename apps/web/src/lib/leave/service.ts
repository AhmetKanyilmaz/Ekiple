import type {
  Database,
  LeaveBalance,
  LeaveRequest,
} from "@workforce/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";

import { ApiProblem } from "../api/problem";
import { loadAllPages } from "../supabase/load-all";

export async function listLeaveRequests(
  supabase: SupabaseClient<Database>,
  status?: Database["public"]["Enums"]["leave_request_status"],
): Promise<LeaveRequest[]> {
  const requests = await loadAllPages((from, to) => {
    let query = supabase
      .from("leave_requests")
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
  const branchIds = [...new Set(requests.data.map((item) => item.branch_id))];
  const requestIds = requests.data.map((item) => item.id);
  const [employees, branches, documents] = await Promise.all([
    supabase.from("employees").select("id, full_name").in("id", employeeIds),
    supabase.from("branches").select("id, name").in("id", branchIds),
    supabase
      .from("leave_request_documents")
      .select("*")
      .in("leave_request_id", requestIds)
      .order("created_at"),
  ]);
  if (employees.error || branches.error || documents.error)
    throw new ApiProblem("INTERNAL_ERROR", 500);

  const employeeNames = new Map(
    employees.data.map((item) => [item.id, item.full_name]),
  );
  const branchNames = new Map(
    branches.data.map((item) => [item.id, item.name]),
  );
  const documentsByRequest = new Map<string, LeaveRequest["documents"]>();
  for (const document of documents.data) {
    const items = documentsByRequest.get(document.leave_request_id) ?? [];
    items.push({
      id: document.id,
      fileName: document.file_name,
      mimeType: document.mime_type,
      sizeBytes: document.size_bytes,
      createdAt: document.created_at,
    });
    documentsByRequest.set(document.leave_request_id, items);
  }

  return requests.data.map((item) => ({
    id: item.id,
    employeeId: item.employee_id,
    employeeName: employeeNames.get(item.employee_id) ?? "Erişilemeyen çalışan",
    branchId: item.branch_id,
    branchName: branchNames.get(item.branch_id) ?? "Erişilemeyen şube",
    leaveType: item.leave_type,
    startDate: item.start_date,
    endDate: item.end_date,
    portion: item.portion,
    durationDays: item.duration_days ?? 0,
    reason: item.reason,
    status: item.status,
    reviewComment: item.review_comment,
    cancellationReason: item.cancellation_reason,
    createdAt: item.created_at,
    reviewedAt: item.reviewed_at,
    cancelledAt: item.cancelled_at,
    documents: documentsByRequest.get(item.id) ?? [],
  }));
}

export async function listLeaveBalances(
  supabase: SupabaseClient<Database>,
): Promise<LeaveBalance[]> {
  const result = await supabase
    .from("leave_balance_transactions")
    .select("employee_id, leave_type, amount_days");
  if (result.error) throw new ApiProblem("INTERNAL_ERROR", 500);

  const totals = new Map<string, LeaveBalance>();
  for (const item of result.data) {
    const key = `${item.employee_id}:${item.leave_type}`;
    const current = totals.get(key);
    totals.set(key, {
      employeeId: item.employee_id,
      leaveType: item.leave_type,
      balanceDays: (current?.balanceDays ?? 0) + item.amount_days,
    });
  }
  return [...totals.values()];
}

export function mapLeaveError(error: { code?: string; message?: string }) {
  if (error.code === "P0001" && error.message?.includes("PERIOD_CLOSED"))
    return new ApiProblem("PERIOD_CLOSED", 409);
  if (error.code === "42501") return new ApiProblem("FORBIDDEN", 403);
  if (error.code === "P0002") return new ApiProblem("NOT_FOUND", 404);
  if (["22023", "23514", "23505", "23P01"].includes(error.code ?? ""))
    return new ApiProblem("CONFLICT", 409);
  return new ApiProblem("INTERNAL_ERROR", 500);
}
