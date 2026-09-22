import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { buildReport } from "@/lib/report/service";
import { branchSelect, toBranch } from "@/lib/workforce/branch";
import { listEmployees } from "@/lib/workforce/employee";

import { ReportsView } from "./reports-view";

type Props = {
  searchParams: Promise<{
    from?: string;
    to?: string;
    branchId?: string;
    employeeId?: string;
    outcome?: string;
  }>;
};

export default async function ReportsPage({ searchParams }: Props) {
  const search = await searchParams;
  const today = new Date();
  const defaultTo = today.toISOString().slice(0, 10);
  const monthAgo = new Date(today);
  monthAgo.setDate(today.getDate() - 30);
  const from = /^\d{4}-\d{2}-\d{2}$/.test(search.from ?? "")
    ? search.from!
    : monthAgo.toISOString().slice(0, 10);
  const to = /^\d{4}-\d{2}-\d{2}$/.test(search.to ?? "")
    ? search.to!
    : defaultTo;
  const { supabase, authorizationContext } = await loadAuthorizationRequest();
  const [rows, branchesResult, employees] = await Promise.all([
    buildReport(supabase, {
      from,
      to,
      branchId: search.branchId || undefined,
      employeeId: search.employeeId || undefined,
      outcome: validOutcome(search.outcome),
    }),
    supabase.from("branches").select(branchSelect).order("name"),
    listEmployees(supabase, authorizationContext.membership.role === "OWNER"),
  ]);
  if (branchesResult.error) throw new Error("Şubeler yüklenemedi");
  return (
    <ReportsView
      branches={branchesResult.data.map(toBranch)}
      employees={employees}
      filters={{
        from,
        to,
        branchId: search.branchId,
        employeeId: search.employeeId,
        outcome: search.outcome,
      }}
      rows={rows}
    />
  );
}

function validOutcome(value?: string) {
  const values = [
    "ATTENDED",
    "NO_SHOW",
    "EXCUSED_ABSENCE",
    "MISSING_CHECKOUT",
    "UNSCHEDULED",
    "BRANCH_MISMATCH",
    "LATE",
    "EARLY_DEPARTURE",
    "BREAK_EXCEEDED",
    "CORRECTED",
  ] as const;
  return values.find((item) => item === value);
}
