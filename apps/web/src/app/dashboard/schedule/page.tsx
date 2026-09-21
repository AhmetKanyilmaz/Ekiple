import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { listShiftAssignments, listShiftTemplates } from "@/lib/shift/list";
import { branchSelect, toBranch } from "@/lib/workforce/branch";
import { listEmployees } from "@/lib/workforce/employee";

import { ScheduleManager } from "./schedule-manager";

type PageProps = { searchParams: Promise<{ date?: string; view?: string }> };

export default async function SchedulePage({ searchParams }: PageProps) {
  const query = await searchParams;
  const baseDate = parseDate(query.date) ?? startOfToday();
  const view = query.view === "month" ? "month" : "week";
  const { from, to, previous, next } = rangeFor(baseDate, view);
  const { supabase, authorizationContext } = await loadAuthorizationRequest();
  const isOwner = authorizationContext.membership.role === "OWNER";
  const [templates, shifts, employees, branchesResult] = await Promise.all([
    listShiftTemplates(supabase),
    listShiftAssignments(supabase, from, to),
    listEmployees(supabase, isOwner),
    supabase
      .from("branches")
      .select(branchSelect)
      .eq("is_active", true)
      .order("name"),
  ]);
  if (branchesResult.error) throw new Error("Şubeler yüklenemedi");

  return (
    <ScheduleManager
      branches={branchesResult.data.map(toBranch)}
      employees={employees.filter((employee) => employee.status === "ACTIVE")}
      from={from}
      isOwner={isOwner}
      next={next}
      previous={previous}
      shifts={shifts}
      templates={templates}
      to={to}
      view={view}
    />
  );
}

function parseDate(value?: string) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const result = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(result.getTime()) ? null : result;
}

function startOfToday() {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}

function rangeFor(base: Date, view: "week" | "month") {
  let start: Date;
  let end: Date;
  if (view === "month") {
    start = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), 1));
    end = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0));
  } else {
    const day = base.getUTCDay() || 7;
    start = new Date(base);
    start.setUTCDate(base.getUTCDate() - day + 1);
    end = new Date(start);
    end.setUTCDate(start.getUTCDate() + 6);
  }
  const previous = new Date(start);
  const next = new Date(start);
  if (view === "month") {
    previous.setUTCMonth(previous.getUTCMonth() - 1);
    next.setUTCMonth(next.getUTCMonth() + 1);
  } else {
    previous.setUTCDate(previous.getUTCDate() - 7);
    next.setUTCDate(next.getUTCDate() + 7);
  }
  return {
    from: iso(start),
    to: iso(end),
    previous: iso(previous),
    next: iso(next),
  };
}

function iso(date: Date) {
  return date.toISOString().slice(0, 10);
}
