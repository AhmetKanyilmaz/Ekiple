import Link from "next/link";
import { ArrowUpRight, ClipboardCheck, TriangleAlert } from "lucide-react";

import { MetricStrip, type MetricItem } from "@/components/ui/metric-strip";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";

import {
  loadAuthorizationContext,
  loadAuthorizationRequest,
} from "@/lib/auth/authorization-context";

export default async function DashboardPage() {
  const context = await loadAuthorizationContext();
  if (context.membership.role === "EMPLOYEE") return <EmployeeDashboard />;

  const { supabase } = await loadAuthorizationRequest();
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const tomorrow = new Date(`${today}T00:00:00+03:00`);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const [active, sessions, shifts, pending, employees, branches] =
    await Promise.all([
      supabase
        .from("attendance_sessions")
        .select(
          "id, employee_id, branch_id, state, check_in_at, current_break_started_at",
        )
        .in("state", ["WORKING", "ON_BREAK"]),
      supabase
        .from("attendance_sessions")
        .select(
          "id, shift_assignment_id, is_unscheduled, shift_branch_mismatch, checkout_branch_mismatch, potential_missing_checkout",
        )
        .gte("check_in_at", `${today}T00:00:00+03:00`)
        .lt("check_in_at", tomorrow.toISOString()),
      supabase
        .from("shift_assignments")
        .select("id, planned_start_at, plan_snapshot")
        .eq("planned_local_date", today)
        .eq("status", "SCHEDULED"),
      supabase
        .from("correction_requests")
        .select("id", { count: "exact", head: true })
        .eq("status", "PENDING"),
      supabase.from("employees").select("id, full_name"),
      supabase.from("branches").select("id, name"),
    ]);
  if (
    active.error ||
    sessions.error ||
    shifts.error ||
    pending.error ||
    employees.error ||
    branches.error
  )
    throw new Error("Operasyon özeti yüklenemedi");

  const employeeNames = new Map(
    employees.data.map((item) => [item.id, item.full_name]),
  );
  const branchNames = new Map(
    branches.data.map((item) => [item.id, item.name]),
  );
  const attendedShiftIds = new Set(
    sessions.data.flatMap((item) =>
      item.shift_assignment_id ? [item.shift_assignment_id] : [],
    ),
  );
  const currentTime = new Date().getTime();
  const delayed = shifts.data.filter((shift) => {
    const snapshot = shift.plan_snapshot as Record<string, unknown>;
    const tolerance = Number(snapshot.lateToleranceMinutes ?? 0) * 60_000;
    return (
      !attendedShiftIds.has(shift.id) &&
      currentTime > new Date(shift.planned_start_at).getTime() + tolerance
    );
  }).length;
  const unscheduled = sessions.data.filter(
    (item) => item.is_unscheduled,
  ).length;
  const mismatch = sessions.data.filter(
    (item) => item.shift_branch_mismatch || item.checkout_branch_mismatch,
  ).length;
  const missing = sessions.data.filter(
    (item) => item.potential_missing_checkout,
  ).length;
  const metrics: MetricItem[] = [
    {
      label: "Çalışıyor",
      value: active.data.filter((item) => item.state === "WORKING").length,
      tone: "success",
    },
    {
      label: "Molada",
      value: active.data.filter((item) => item.state === "ON_BREAK").length,
    },
    { label: "Geciken", value: delayed, tone: delayed ? "warning" : "neutral" },
    {
      label: "Plansız giriş",
      value: unscheduled,
      tone: unscheduled ? "warning" : "neutral",
    },
    {
      label: "Şube uyumsuz",
      value: mismatch,
      tone: mismatch ? "warning" : "neutral",
    },
    {
      label: "Eksik çıkış",
      value: missing,
      tone: missing ? "danger" : "neutral",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        description="Yetkili olduğunuz şubelerdeki canlı durum ve istisnalar. Vardiyasız girişlere izin verilir ve burada açıkça işaretlenir."
        title="Genel bakış"
      />
      <section
        aria-label="Bugünün operasyonu"
        className="surface-panel overflow-hidden"
      >
        <MetricStrip items={metrics} />
      </section>
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <section className="surface-panel p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold">Şu anda iş yerinde</h2>
              <p className="mt-1 text-xs text-slate-500">
                Çalışıyor ve molada durumları
              </p>
            </div>
            <span className="tabular-nums text-sm font-semibold text-signal">
              {active.data.length} kişi
            </span>
          </div>
          <div className="mt-4 space-y-2">
            {active.data.map((item) => (
              <div
                className="flex items-center justify-between gap-3 border-b border-line py-3 last:border-b-0"
                key={item.id}
              >
                <div>
                  <p className="text-sm font-medium">
                    {employeeNames.get(item.employee_id) ?? "Çalışan"}
                  </p>
                  <p className="text-xs text-slate-500">
                    {branchNames.get(item.branch_id) ?? "Şube"} ·{" "}
                    {new Date(item.check_in_at).toLocaleTimeString("tr-TR", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}{" "}
                    giriş
                  </p>
                </div>
                <StatusBadge
                  tone={item.state === "ON_BREAK" ? "warning" : "success"}
                >
                  {item.state === "ON_BREAK" ? "Molada" : "Çalışıyor"}
                </StatusBadge>
              </div>
            ))}
            {!active.data.length ? (
              <p className="py-8 text-center text-sm text-slate-500">
                Şu anda açık devam kaydı yok.
              </p>
            ) : null}
          </div>
        </section>
        <section className="surface-panel p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <TriangleAlert
              aria-hidden="true"
              className="text-warning"
              size={18}
            />
            <h2 className="font-semibold">İnceleme gerektirenler</h2>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {pending.count ?? 0} bekleyen düzeltme veya mazeret talebi
          </p>
          <div className="mt-5 grid gap-2">
            <QuickLink
              href="/dashboard/corrections"
              icon={<ClipboardCheck aria-hidden="true" size={17} />}
              label="Talepleri incele"
            />
            <QuickLink
              href="/dashboard/reports?outcome=UNSCHEDULED"
              icon={<TriangleAlert aria-hidden="true" size={17} />}
              label="Plansız girişleri gör"
            />
            <QuickLink
              href="/dashboard/reports?outcome=MISSING_CHECKOUT"
              icon={<TriangleAlert aria-hidden="true" size={17} />}
              label="Eksik çıkışları gör"
            />
          </div>
        </section>
      </div>
    </div>
  );
}

function EmployeeDashboard() {
  return (
    <div className="space-y-6">
      <PageHeader
        description="Vardiya ve devam bilgilerinize mobil uygulamadan ulaşabilirsiniz."
        title="Genel bakış"
      />
      <section aria-label="Çalışan hesabı" className="surface-panel p-6">
        <h2 className="font-semibold">Hesabınız hazır</h2>
        <p className="mt-2 text-sm text-slate-600">
          Vardiya, QR devam işlemleri, geçmiş ve düzeltme talepleri mobil
          uygulamada kullanılabilir.
        </p>
      </section>
    </div>
  );
}

function QuickLink({
  href,
  icon,
  label,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <Link
      className="group flex items-center gap-3 rounded-lg border border-line px-3 py-3 text-sm font-semibold text-slate-700 motion-safe:transition-colors hover:border-signal/40 hover:bg-signal/5 hover:text-spruce"
      href={href}
    >
      <span className="text-slate-400 group-hover:text-signal">{icon}</span>
      <span className="min-w-0 flex-1">{label}</span>
      <ArrowUpRight aria-hidden="true" className="text-slate-400" size={16} />
    </Link>
  );
}
