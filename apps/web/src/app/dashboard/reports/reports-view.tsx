import type {
  Branch,
  Employee,
  LeaveType,
  MembershipRole,
  ReportRow,
  TimesheetClosurePreview,
  TimesheetReport,
  TimesheetSummary,
} from "@workforce/contracts";

import { MetricStrip, type MetricItem } from "@/components/ui/metric-strip";
import { PageHeader } from "@/components/ui/page-header";

import { TimesheetPeriodControls } from "./timesheet-period-controls";

const outcomes = {
  ATTENDED: "Katıldı",
  NO_SHOW: "Gelmedi",
  EXCUSED_ABSENCE: "Mazeretli",
  MISSING_CHECKOUT: "Eksik çıkış",
  UNSCHEDULED: "Plansız çalışma",
  BRANCH_MISMATCH: "Şube uyumsuzluğu",
  LATE: "Geç gelen",
  EARLY_DEPARTURE: "Erken çıkan",
  BREAK_EXCEEDED: "Molayı aşan",
  CORRECTED: "Düzeltilen",
} as const;

const leaveTypes: Record<LeaveType, string> = {
  ANNUAL: "Yıllık",
  SICK: "Hastalık",
  UNPAID: "Ücretsiz",
  EXCUSE: "Mazeret",
  OTHER: "Diğer",
};

export function ReportsView({
  branches,
  employees,
  filters,
  rows,
  timesheetPreview,
  timesheetReport,
  role,
}: {
  branches: Branch[];
  employees: Employee[];
  filters: {
    from: string;
    to: string;
    branchId?: string;
    employeeId?: string;
    outcome?: string;
  };
  rows: ReportRow[];
  timesheetPreview: TimesheetClosurePreview | null;
  timesheetReport: TimesheetReport;
  role: MembershipRole;
}) {
  const summaries = timesheetReport.rows;
  const query = new URLSearchParams(
    Object.entries(filters).filter(([, value]) => value) as [string, string][],
  ).toString();
  const metrics = {
    attended: rows.filter((row) => row.outcome === "ATTENDED").length,
    noShow: rows.filter((row) => row.outcome === "NO_SHOW").length,
    excused: rows.filter((row) => row.outcome === "EXCUSED_ABSENCE").length,
    missing: rows.filter((row) => row.outcome === "MISSING_CHECKOUT").length,
  };
  const metricItems: MetricItem[] = [
    { label: "Katılım", value: metrics.attended, tone: "success" },
    {
      label: "Gelmedi",
      value: metrics.noShow,
      tone: metrics.noShow ? "danger" : "neutral",
    },
    { label: "Mazeretli", value: metrics.excused },
    {
      label: "Eksik çıkış",
      value: metrics.missing,
      tone: metrics.missing ? "warning" : "neutral",
    },
  ];
  return (
    <div className="space-y-6">
      <PageHeader
        action={
          <a
            className="primary-button"
            href={`/api/v1/reports/attendance/csv?${query}`}
          >
            CSV indir
          </a>
        }
        description="Gerçekleşen şube kaydı korunur; çalışan daha sonra başka şubeye taşınsa bile geçmiş rapor değişmez."
        title="Devam raporları"
      />
      <form className="surface-panel grid gap-3 p-4 md:grid-cols-3 lg:grid-cols-6">
        <label>
          <span className="field-label">Başlangıç</span>
          <input
            className="field-input"
            defaultValue={filters.from}
            name="from"
            type="date"
          />
        </label>
        <label>
          <span className="field-label">Bitiş</span>
          <input
            className="field-input"
            defaultValue={filters.to}
            name="to"
            type="date"
          />
        </label>
        <label>
          <span className="field-label">Şube</span>
          <select
            className="field-input"
            defaultValue={filters.branchId ?? ""}
            name="branchId"
          >
            <option value="">Tümü</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="field-label">Çalışan</span>
          <select
            className="field-input"
            defaultValue={filters.employeeId ?? ""}
            name="employeeId"
          >
            <option value="">Tümü</option>
            {employees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.fullName}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="field-label">Durum</span>
          <select
            className="field-input"
            defaultValue={filters.outcome ?? ""}
            name="outcome"
          >
            <option value="">Tümü</option>
            {Object.entries(outcomes).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button
          className="mt-auto h-11 rounded-xl bg-brand px-4 text-sm font-semibold text-white"
          type="submit"
        >
          Uygula
        </button>
      </form>
      <section className="surface-panel overflow-hidden">
        <MetricStrip items={metricItems} />
      </section>
      <TimesheetPeriodControls
        branchName={
          branches.find((branch) => branch.id === filters.branchId)?.name ??
          null
        }
        preview={timesheetPreview}
        report={timesheetReport}
        role={role}
      />
      <section aria-label="Puantaj özeti">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold">Aylık puantaj özeti</h2>
            <p className="mt-1 text-sm text-slate-500">
              Çalışma, mola, vardiya, devamsızlık ve onaylı izin toplamları.{" "}
              {timesheetReport.source === "SNAPSHOT"
                ? `Sabit snapshot · sürüm ${timesheetReport.period?.version}`
                : "Canlı veriler"}
            </p>
          </div>
          <a
            className="rounded-xl border border-accent px-4 py-2 text-sm font-semibold text-accent"
            href={`/api/v1/reports/timesheet/csv?${query}`}
          >
            Puantaj CSV indir
          </a>
        </div>
        <div className="surface-panel mt-4 overflow-x-auto">
          <table aria-label="Puantaj özeti" className="min-w-[1100px] text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="p-4">Çalışan</th>
                <th className="p-4">Net çalışma</th>
                <th className="p-4">Mola</th>
                <th className="p-4">Planlanan</th>
                <th className="p-4">Günler</th>
                <th className="p-4">İzinler</th>
                <th className="p-4">Kalan yıllık</th>
                <th className="p-4">Uyarılar</th>
              </tr>
            </thead>
            <tbody>
              {summaries.map((summary) => (
                <tr
                  className="border-t border-slate-100"
                  key={summary.employeeId}
                >
                  <td className="p-4">
                    <p className="font-medium">{summary.employeeName}</p>
                    <p className="text-xs text-slate-500">
                      {summary.employeeNumber}
                    </p>
                  </td>
                  <td className="tabular-nums p-4 font-semibold">
                    {duration(summary.workedSeconds)}
                  </td>
                  <td className="tabular-nums p-4">
                    {duration(summary.breakSeconds)}
                  </td>
                  <td className="tabular-nums p-4">
                    {duration(summary.scheduledSeconds)}
                  </td>
                  <td className="p-4 text-xs">
                    {summary.attendedDays} çalışılan · {summary.scheduledDays}{" "}
                    planlı · {summary.noShowDays} gelmedi
                  </td>
                  <td className="p-4 text-xs">{leaveSummary(summary)}</td>
                  <td className="p-4 font-semibold">
                    {summary.annualLeaveBalanceDays} gün
                  </td>
                  <td className="p-4 text-xs">
                    {summary.lateCount} geç · {summary.missingCheckoutCount}{" "}
                    eksik çıkış
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!summaries.length ? (
            <p className="p-8 text-center text-sm text-slate-500">
              Bu dönemde puantaj kaydı bulunamadı.
            </p>
          ) : null}
        </div>
      </section>
      <div className="surface-panel overflow-x-auto">
        <table aria-label="Devam kayıtları" className="min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="p-4">Tarih / çalışan</th>
              <th className="p-4">Şube</th>
              <th className="p-4">Durum</th>
              <th className="p-4">Giriş / çıkış</th>
              <th className="p-4">İşaretler</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr className="border-t border-slate-100" key={row.id}>
                <td className="p-4">
                  <p className="font-medium">{row.employeeName}</p>
                  <p className="text-xs text-slate-500">
                    {row.localDate} · {row.employeeNumber}
                  </p>
                </td>
                <td className="p-4">{row.branchName}</td>
                <td className="p-4">
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold">
                    {outcomes[row.outcome]}
                    {row.leaveType ? ` · ${leaveTypes[row.leaveType]}` : ""}
                  </span>
                </td>
                <td className="tabular-nums p-4 text-xs text-slate-600">
                  {clock(row.checkInAt)} – {clock(row.checkOutAt)}
                </td>
                <td className="p-4 text-xs text-slate-500">{flags(row)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length ? (
          <p className="p-10 text-center text-sm text-slate-500">
            Bu filtrelerde kayıt bulunamadı.
          </p>
        ) : null}
      </div>
    </div>
  );
}
function duration(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${hours} sa ${minutes} dk`;
}
function leaveSummary(summary: TimesheetSummary) {
  const values = [
    summary.leaveDays.annual > 0 && `Yıllık ${summary.leaveDays.annual}`,
    summary.leaveDays.sick > 0 && `Hastalık ${summary.leaveDays.sick}`,
    summary.leaveDays.unpaid > 0 && `Ücretsiz ${summary.leaveDays.unpaid}`,
    summary.leaveDays.excuse > 0 && `Mazeret ${summary.leaveDays.excuse}`,
    summary.leaveDays.other > 0 && `Diğer ${summary.leaveDays.other}`,
  ].filter(Boolean);
  return values.length ? `${values.join(" · ")} gün` : "—";
}

function clock(value: string | null) {
  return value
    ? new Date(value).toLocaleTimeString("tr-TR", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Europe/Istanbul",
      })
    : "—";
}
function flags(row: ReportRow) {
  const values = [
    row.isUnscheduled && "Plansız",
    row.branchMismatch && "Şube uyumsuz",
    (row.lateBeyondToleranceSeconds ?? 0) > 0 && "Geç",
    (row.earlyDepartureBeyondToleranceSeconds ?? 0) > 0 && "Erken",
    row.breakDurationExceeded && "Mola aşıldı",
    row.hasCorrection && "Düzeltildi",
  ].filter(Boolean);
  return values.length ? values.join(" · ") : "—";
}
