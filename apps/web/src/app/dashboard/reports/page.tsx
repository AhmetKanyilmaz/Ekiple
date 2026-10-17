import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { buildReport, buildTimesheetReport } from "@/lib/report/service";
import { previewTimesheetClosure } from "@/lib/timesheet/service";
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
  const defaultTo = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(today);
  const monthStart = `${defaultTo.slice(0, 7)}-01`;
  const from = /^\d{4}-\d{2}-\d{2}$/.test(search.from ?? "")
    ? search.from!
    : monthStart;
  const to = /^\d{4}-\d{2}-\d{2}$/.test(search.to ?? "")
    ? search.to!
    : defaultTo;
  const { supabase, authorizationContext } = await loadAuthorizationRequest();
  const fullMonth = isFullMonth(from, to);
  const [rows, timesheetReport, branchesResult, employees, timesheetPreview] =
    await Promise.all([
      buildReport(supabase, {
        from,
        to,
        branchId: search.branchId || undefined,
        employeeId: search.employeeId || undefined,
        outcome: validOutcome(search.outcome),
      }),
      buildTimesheetReport(supabase, {
        from,
        to,
        branchId: search.branchId || undefined,
        employeeId: search.employeeId || undefined,
      }),
      supabase.from("branches").select(branchSelect).order("name"),
      listEmployees(supabase, authorizationContext.membership.role === "OWNER"),
      search.branchId && fullMonth
        ? previewTimesheetClosure(supabase, {
            branchId: search.branchId,
            periodMonth: from,
          })
        : Promise.resolve(null),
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
      role={authorizationContext.membership.role}
      timesheetPreview={timesheetPreview}
      timesheetReport={timesheetReport}
    />
  );
}

function isFullMonth(from: string, to: string) {
  if (!from.endsWith("-01")) return false;
  const [year, month] = from.split("-").map(Number);
  return to === new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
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
