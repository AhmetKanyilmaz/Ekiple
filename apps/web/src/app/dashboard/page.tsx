import Link from "next/link";
import {
  ArrowUpRight,
  Activity,
  Building2,
  CalendarDays,
  CalendarRange,
  Clock3,
  ClipboardCheck,
  TriangleAlert,
} from "lucide-react";

import { MetricStrip, type MetricItem } from "@/components/ui/metric-strip";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { NoShowAlertList } from "@/components/dashboard/no-show-alert-list";
import { ExpiringDocumentsList } from "@/components/dashboard/expiring-documents-list";

import {
  loadAuthorizationContext,
  loadAuthorizationRequest,
} from "@/lib/auth/authorization-context";
import { filterUpcomingShifts } from "@/lib/dashboard/upcoming-shifts";
import { formatNoShowAlerts } from "@/lib/dashboard/no-show-alerts";
import {
  formatExpiringDocuments,
  requireDocumentDashboardAccess,
  toIstanbulDate,
} from "@/lib/dashboard/expiring-documents";

export default async function DashboardPage() {
  const context = await loadAuthorizationContext();
  if (context.membership.role === "EMPLOYEE") return <EmployeeDashboard />;
  requireDocumentDashboardAccess(context.membership.role);

  const { supabase } = await loadAuthorizationRequest();
  const today = toIstanbulDate(new Date());
  const tomorrow = new Date(`${today}T00:00:00+03:00`);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const now = new Date();
  const upcomingLeaveEndDate = addLocalDays(today, 14);
  const documentExpiryEndDate = addLocalDays(today, 30);

  const [
    active,
    sessions,
    shifts,
    pendingCorrections,
    pendingLeaves,
    employees,
    branches,
    upcomingLeaves,
    upcomingShifts,
    currentAssignments,
    noShowAlerts,
    expiringDocuments,
    documentTypes,
  ] = await Promise.all([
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
    supabase
      .from("leave_requests")
      .select("id", { count: "exact", head: true })
      .eq("status", "PENDING"),
    supabase.from("employees").select("id, full_name").eq("status", "ACTIVE"),
    supabase.from("branches").select("id, name").eq("is_active", true),
    supabase
      .from("leave_requests")
      .select("employee_id, branch_id, leave_type, start_date, end_date")
      .eq("status", "APPROVED")
      .gte("end_date", today)
      .lte("start_date", upcomingLeaveEndDate)
      .order("start_date", { ascending: true })
      .limit(5),
    supabase
      .from("shift_assignments")
      .select(
        "employee_id, branch_id, planned_start_at, planned_local_date, plan_snapshot",
      )
      .eq("status", "SCHEDULED")
      .gte("planned_local_date", today)
      .gte("planned_start_at", now.toISOString())
      .order("planned_start_at", { ascending: true })
      .limit(5),
    supabase
      .from("employee_branch_assignments")
      .select("employee_id, branch_id, assignment_type")
      .eq("assignment_type", "PRIMARY")
      .lte("start_date", today)
      .or(`end_date.is.null,end_date.gte.${today}`),
    supabase
      .from("shift_attendance_alerts")
      .select("id, employee_id, branch_id, shift_assignment_id")
      .eq("status", "NO_SHOW_PENDING")
      .order("detected_at", { ascending: false })
      .limit(8),
    supabase
      .from("employee_documents")
      .select("id, employee_id, document_type_id, expires_on, version")
      .eq("status", "CURRENT")
      .not("expires_on", "is", null)
      .lte("expires_on", documentExpiryEndDate)
      .order("expires_on", { ascending: true })
      .limit(8),
    supabase.from("document_types").select("id, name"),
  ]);
  if (
    active.error ||
    sessions.error ||
    shifts.error ||
    pendingCorrections.error ||
    pendingLeaves.error ||
    employees.error ||
    branches.error ||
    upcomingLeaves.error ||
    upcomingShifts.error ||
    currentAssignments.error ||
    noShowAlerts.error ||
    expiringDocuments.error ||
    documentTypes.error
  )
    throw new Error("Operasyon özeti yüklenemedi");

  const employeeNames = new Map(
    employees.data.map((item) => [item.id, item.full_name]),
  );
  const branchNames = new Map(
    branches.data.map((item) => [item.id, item.name]),
  );
  const noShowShiftIds = noShowAlerts.data.map(
    (alert) => alert.shift_assignment_id,
  );
  const noShowShifts = noShowShiftIds.length
    ? await supabase
        .from("shift_assignments")
        .select("id, planned_start_at")
        .in("id", noShowShiftIds)
    : { data: [], error: null };
  if (noShowShifts.error) throw new Error("Giriş bekleyenler yüklenemedi");
  const noShowItems = formatNoShowAlerts(
    noShowAlerts.data,
    employeeNames,
    branchNames,
    new Map(
      noShowShifts.data.map((shift) => [shift.id, shift.planned_start_at]),
    ),
    now,
  );
  const attendedShiftIds = new Set(
    sessions.data.flatMap((item) =>
      item.shift_assignment_id ? [item.shift_assignment_id] : [],
    ),
  );
  const currentTime = now.getTime();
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
  const pendingReviewCount =
    (pendingCorrections.count ?? 0) + (pendingLeaves.count ?? 0);
  const todayShiftCheckIns = new Set(
    shifts.data.flatMap((shift) =>
      attendedShiftIds.has(shift.id) ? [shift.id] : [],
    ),
  ).size;
  const scheduledWithoutCheckIn = Math.max(
    shifts.data.length - todayShiftCheckIns,
    0,
  );
  const activeEmployeeIds = new Set(employees.data.map((item) => item.id));
  const primaryEmployeesByBranch = new Map<string, Set<string>>();
  for (const assignment of currentAssignments.data) {
    if (!activeEmployeeIds.has(assignment.employee_id)) continue;
    const employeeIds =
      primaryEmployeesByBranch.get(assignment.branch_id) ?? new Set();
    employeeIds.add(assignment.employee_id);
    primaryEmployeesByBranch.set(assignment.branch_id, employeeIds);
  }
  const workforceByBranch = branches.data
    .map((branch) => ({
      ...branch,
      employeeCount: primaryEmployeesByBranch.get(branch.id)?.size ?? 0,
    }))
    .sort((left, right) => right.employeeCount - left.employeeCount);
  const largestBranchWorkforce = Math.max(
    ...workforceByBranch.map((branch) => branch.employeeCount),
    1,
  );
  const upcomingShiftItems = filterUpcomingShifts(upcomingShifts.data, now);
  const documentTypeNames = new Map(
    documentTypes.data.map((item) => [item.id, item.name]),
  );
  const expiringDocumentItems = formatExpiringDocuments(
    expiringDocuments.data.flatMap((document) =>
      document.expires_on
        ? [
            {
              id: document.id,
              employee_id: document.employee_id,
              expires_on: document.expires_on,
              version: document.version,
              employees: {
                full_name: employeeNames.get(document.employee_id) ?? "Çalışan",
              },
              document_types: {
                name:
                  documentTypeNames.get(document.document_type_id) ?? "Belge",
              },
            },
          ]
        : [],
    ),
    today,
  );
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
        description="Ekibinizin bugünkü durumu, planları ve bekleyen talepleri."
        action={
          <p className="flex items-center gap-2 text-sm text-muted">
            <CalendarDays aria-hidden="true" size={17} />
            <time dateTime={today}>
              {new Intl.DateTimeFormat("tr-TR", {
                day: "numeric",
                month: "long",
                weekday: "long",
                timeZone: "Europe/Istanbul",
              }).format(now)}
            </time>
          </p>
        }
        title="Genel bakış"
      />
      <section
        aria-label="Bugünün operasyonu"
        className="surface-panel overflow-hidden"
      >
        <MetricStrip items={metrics} />
      </section>
      <NoShowAlertList alerts={noShowItems} />
      <ExpiringDocumentsList documents={expiringDocumentItems} />
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <section className="surface-panel p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold">Şu anda iş yerinde</h2>
              <p className="mt-1 text-xs text-slate-500">
                Çalışıyor ve molada durumları
              </p>
            </div>
            <span className="tabular-nums text-sm font-semibold text-accent">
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
            {pendingReviewCount} bekleyen inceleme talebi
          </p>
          <div className="mt-5 grid gap-2">
            <QuickLink
              href="/dashboard/operations"
              icon={<Activity aria-hidden="true" size={17} />}
              label="Operasyon merkezini aç"
            />
            <QuickLink
              href="/dashboard/corrections"
              icon={<ClipboardCheck aria-hidden="true" size={17} />}
              label="Düzeltme taleplerini incele"
            />
            <QuickLink
              href="/dashboard/leaves"
              icon={<CalendarDays aria-hidden="true" size={17} />}
              label="İzin taleplerini incele"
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
      <div className="grid items-start gap-5 xl:grid-cols-[1.15fr_1fr]">
        <section
          aria-labelledby="today-shift-summary"
          className="surface-panel p-5 sm:p-6"
        >
          <DashboardSectionTitle
            icon={<CalendarRange aria-hidden="true" size={18} />}
            id="today-shift-summary"
            title="Bugünün vardiya özeti"
          />
          <p className="mt-1 text-sm text-slate-500">
            Planlanan çalışma ile gerçekleşen girişleri aynı yerde takip edin.
          </p>
          <div className="mt-5 grid grid-cols-3 divide-x divide-line rounded-lg border border-line bg-canvas/55">
            <SummaryMetric label="Planlı" value={shifts.data.length} />
            <SummaryMetric label="Giriş yaptı" value={todayShiftCheckIns} />
            <SummaryMetric
              label="Bekleniyor"
              tone={scheduledWithoutCheckIn ? "warning" : "neutral"}
              value={scheduledWithoutCheckIn}
            />
          </div>
          <DashboardCardLink
            href="/dashboard/schedule"
            label="Vardiya planını aç"
          />
        </section>

        <section
          aria-labelledby="upcoming-leaves"
          className="surface-panel p-5 sm:p-6"
        >
          <DashboardSectionTitle
            icon={<CalendarDays aria-hidden="true" size={18} />}
            id="upcoming-leaves"
            title="Yaklaşan izinler"
          />
          <p className="mt-1 text-sm text-slate-500">
            Önümüzdeki 14 gün içindeki onaylı izinler.
          </p>
          <div className="mt-4 divide-y divide-line">
            {upcomingLeaves.data.map((leave) => (
              <div
                className="flex items-center justify-between gap-3 py-3"
                key={`${leave.employee_id}-${leave.start_date}`}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">
                    {employeeNames.get(leave.employee_id) ?? "Çalışan"}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">
                    {branchNames.get(leave.branch_id) ?? "Şube"} ·{" "}
                    {leaveTypeLabel(leave.leave_type)}
                  </p>
                </div>
                <time className="shrink-0 text-right text-xs font-medium text-slate-600">
                  {formatDateRange(leave.start_date, leave.end_date)}
                </time>
              </div>
            ))}
            {!upcomingLeaves.data.length ? (
              <p className="py-7 text-center text-sm text-slate-500">
                Önümüzdeki 14 gün için onaylı izin yok.
              </p>
            ) : null}
          </div>
          <DashboardCardLink
            href="/dashboard/leaves"
            label="İzin yönetimini aç"
          />
        </section>

        <section
          aria-labelledby="branch-workforce-distribution"
          className="surface-panel p-5 sm:p-6"
        >
          <DashboardSectionTitle
            icon={<Building2 aria-hidden="true" size={18} />}
            id="branch-workforce-distribution"
            title="Şube kadro dağılımı"
          />
          <p className="mt-1 text-sm text-slate-500">
            Aktif çalışanların ana şube atamalarına göre dağılımı.
          </p>
          <div className="mt-5 max-h-72 space-y-4 overflow-y-auto pr-2">
            {workforceByBranch.map((branch) => (
              <div key={branch.id}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="truncate font-medium text-ink">
                    {branch.name}
                  </span>
                  <span className="shrink-0 tabular-nums text-xs font-semibold text-accent">
                    {branch.employeeCount} çalışan
                  </span>
                </div>
                <div
                  aria-hidden="true"
                  className="mt-2 h-1.5 overflow-hidden rounded-full bg-canvas"
                >
                  <div
                    className="h-full rounded-full bg-accent"
                    style={{
                      width: `${(branch.employeeCount / largestBranchWorkforce) * 100}%`,
                    }}
                  />
                </div>
              </div>
            ))}
            {!workforceByBranch.length ? (
              <p className="py-7 text-center text-sm text-slate-500">
                Yetkili olduğunuz aktif şube bulunmuyor.
              </p>
            ) : null}
          </div>
          <DashboardCardLink
            href="/dashboard/branches"
            label="Şube yönetimini aç"
          />
        </section>

        <section
          aria-labelledby="upcoming-shifts"
          className="surface-panel p-5 sm:p-6"
        >
          <DashboardSectionTitle
            icon={<Clock3 aria-hidden="true" size={18} />}
            id="upcoming-shifts"
            title="Yaklaşan vardiyalar"
          />
          <p className="mt-1 text-sm text-slate-500">
            Yetkili olduğunuz şubelerdeki sıradaki beş vardiya.
          </p>
          <div className="mt-4 divide-y divide-line">
            {upcomingShiftItems.map((shift) => (
              <div
                className="flex items-center justify-between gap-3 py-3"
                key={`${shift.employee_id}-${shift.planned_start_at}`}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">
                    {employeeNames.get(shift.employee_id) ?? "Çalışan"}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">
                    {branchNames.get(shift.branch_id) ?? "Şube"} ·{" "}
                    {shiftName(shift.plan_snapshot)}
                  </p>
                </div>
                <time
                  className="shrink-0 text-right text-xs font-medium text-slate-600"
                  dateTime={shift.planned_start_at}
                >
                  {formatShiftStart(
                    shift.planned_start_at,
                    shift.planned_local_date,
                    today,
                  )}
                </time>
              </div>
            ))}
            {!upcomingShiftItems.length ? (
              <p className="py-7 text-center text-sm text-slate-500">
                Yaklaşan planlı vardiya yok.
              </p>
            ) : null}
          </div>
          <DashboardCardLink href="/dashboard/schedule" label="Takvimi aç" />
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
      className="group flex items-center gap-3 rounded-lg border border-line px-3 py-3 text-sm font-semibold text-slate-700 motion-safe:transition-colors hover:border-accent/40 hover:bg-accent/5 hover:text-brand"
      href={href}
    >
      <span className="text-slate-400 group-hover:text-accent">{icon}</span>
      <span className="min-w-0 flex-1">{label}</span>
      <ArrowUpRight aria-hidden="true" className="text-slate-400" size={16} />
    </Link>
  );
}

function DashboardSectionTitle({
  icon,
  id,
  title,
}: {
  icon: React.ReactNode;
  id: string;
  title: string;
}) {
  return (
    <div className="flex items-center gap-2 text-brand">
      <span className="grid size-8 place-items-center rounded-lg bg-accent/10 text-accent">
        {icon}
      </span>
      <h2 className="font-semibold text-ink" id={id}>
        {title}
      </h2>
    </div>
  );
}

function SummaryMetric({
  label,
  tone = "neutral",
  value,
}: {
  label: string;
  tone?: "neutral" | "warning";
  value: number;
}) {
  return (
    <div className="min-w-0 px-3 py-3 first:pl-4 last:pr-4 sm:px-4">
      <p className="truncate text-xs text-slate-500">{label}</p>
      <p
        className={`mt-1 tabular-nums text-xl font-semibold ${
          tone === "warning" ? "text-warning" : "text-ink"
        }`}
      >
        {value}
      </p>
    </div>
  );
}

function DashboardCardLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-accent motion-safe:transition-colors hover:text-brand"
      href={href}
    >
      {label}
      <ArrowUpRight aria-hidden="true" size={16} />
    </Link>
  );
}

function addLocalDays(dateValue: string, days: number) {
  const date = new Date(`${dateValue}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function leaveTypeLabel(type: string) {
  const labels: Record<string, string> = {
    ANNUAL: "Yıllık izin",
    EXCUSE: "Mazeret izni",
    OTHER: "Diğer izin",
    SICK: "Hastalık izni",
    UNPAID: "Ücretsiz izin",
  };
  return labels[type] ?? "İzin";
}

function formatDateRange(startDate: string, endDate: string) {
  const formatter = new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "short",
  });
  const start = formatter.format(new Date(`${startDate}T12:00:00Z`));
  if (startDate === endDate) return start;
  return `${start} – ${formatter.format(new Date(`${endDate}T12:00:00Z`))}`;
}

function shiftName(snapshot: unknown) {
  if (!snapshot || typeof snapshot !== "object") return "Vardiya";
  const name = (snapshot as Record<string, unknown>).name;
  return typeof name === "string" && name.trim() ? name : "Vardiya";
}

function formatShiftStart(
  plannedStartAt: string,
  plannedLocalDate: string,
  today: string,
) {
  const time = new Intl.DateTimeFormat("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Istanbul",
  }).format(new Date(plannedStartAt));
  if (plannedLocalDate === today) return `Bugün · ${time}`;
  const date = new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "short",
    timeZone: "Europe/Istanbul",
  }).format(new Date(plannedStartAt));
  return `${date} · ${time}`;
}
