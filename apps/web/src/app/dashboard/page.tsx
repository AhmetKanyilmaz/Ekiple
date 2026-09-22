import Link from "next/link";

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

  return (
    <div>
      <p className="text-sm font-semibold text-emerald-700">
        BUGÜN · CANLI OPERASYON
      </p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">
        Genel bakış
      </h1>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
        Vardiyasız girişlere izin verilir ve burada açıkça işaretlenir. Sayılar
        yalnızca yetkili olduğunuz şubeleri kapsar.
      </p>
      <div className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-6">
        <Metric
          label="Çalışıyor"
          tone="green"
          value={active.data.filter((item) => item.state === "WORKING").length}
        />
        <Metric
          label="Molada"
          value={active.data.filter((item) => item.state === "ON_BREAK").length}
        />
        <Metric
          label="Geciken"
          tone={delayed ? "amber" : undefined}
          value={delayed}
        />
        <Metric
          label="Plansız giriş"
          tone={unscheduled ? "amber" : undefined}
          value={unscheduled}
        />
        <Metric
          label="Şube uyumsuz"
          tone={mismatch ? "amber" : undefined}
          value={mismatch}
        />
        <Metric
          label="Eksik çıkış"
          tone={missing ? "red" : undefined}
          value={missing}
        />
      </div>
      <div className="mt-6 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold">Şu anda iş yerinde</h2>
              <p className="mt-1 text-xs text-slate-500">
                Çalışıyor ve molada durumları
              </p>
            </div>
            <span className="text-sm font-semibold text-emerald-700">
              {active.data.length} kişi
            </span>
          </div>
          <div className="mt-4 space-y-2">
            {active.data.map((item) => (
              <div
                className="flex items-center justify-between rounded-xl bg-slate-50 p-3"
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
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.state === "ON_BREAK" ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}
                >
                  {item.state === "ON_BREAK" ? "Molada" : "Çalışıyor"}
                </span>
              </div>
            ))}
            {!active.data.length ? (
              <p className="py-8 text-center text-sm text-slate-500">
                Şu anda açık devam kaydı yok.
              </p>
            ) : null}
          </div>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold">İnceleme gerektirenler</h2>
          <p className="mt-1 text-sm text-slate-500">
            {pending.count ?? 0} bekleyen düzeltme veya mazeret talebi
          </p>
          <div className="mt-5 grid gap-2">
            <QuickLink href="/dashboard/corrections" label="Talepleri incele" />
            <QuickLink
              href="/dashboard/reports?outcome=UNSCHEDULED"
              label="Plansız girişleri gör"
            />
            <QuickLink
              href="/dashboard/reports?outcome=MISSING_CHECKOUT"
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
    <div>
      <p className="text-sm font-semibold text-emerald-700">ÇALIŞAN HESABI</p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">
        Genel bakış
      </h1>
      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="font-semibold">Hesabınız hazır</h2>
        <p className="mt-2 text-sm text-slate-600">
          Vardiya, QR devam işlemleri, geçmiş ve düzeltme talepleri mobil
          uygulamada kullanılabilir.
        </p>
      </section>
    </div>
  );
}

function Metric({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone?: "green" | "amber" | "red";
}) {
  const color =
    tone === "green"
      ? "text-emerald-700"
      : tone === "amber"
        ? "text-amber-700"
        : tone === "red"
          ? "text-red-700"
          : "text-slate-900";
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-semibold ${color}`}>{value}</p>
    </div>
  );
}

function QuickLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50"
      href={href}
    >
      {label} →
    </Link>
  );
}
