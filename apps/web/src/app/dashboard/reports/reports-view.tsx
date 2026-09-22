import type { Branch, Employee, ReportRow } from "@workforce/contracts";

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

export function ReportsView({
  branches,
  employees,
  filters,
  rows,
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
}) {
  const query = new URLSearchParams(
    Object.entries(filters).filter(([, value]) => value) as [string, string][],
  ).toString();
  const metrics = {
    attended: rows.filter((row) => row.outcome === "ATTENDED").length,
    noShow: rows.filter((row) => row.outcome === "NO_SHOW").length,
    excused: rows.filter((row) => row.outcome === "EXCUSED_ABSENCE").length,
    missing: rows.filter((row) => row.outcome === "MISSING_CHECKOUT").length,
  };
  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-emerald-700">
            OPERASYON RAPORLARI
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">
            Devam raporları
          </h1>
          <p className="mt-2 max-w-3xl text-sm text-slate-600">
            Gerçekleşen şube kaydı korunur; çalışan daha sonra başka şubeye
            taşınsa bile geçmiş rapor değişmez.
          </p>
        </div>
        <a
          className="rounded-xl bg-[#12372a] px-5 py-3 text-center text-sm font-semibold text-white"
          href={`/api/v1/reports/attendance/csv?${query}`}
        >
          CSV indir
        </a>
      </div>
      <form className="mt-6 grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 md:grid-cols-3 lg:grid-cols-6">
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
          className="mt-auto h-11 rounded-xl bg-emerald-800 px-4 text-sm font-semibold text-white"
          type="submit"
        >
          Uygula
        </button>
      </form>
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Katılım" value={metrics.attended} />
        <Metric label="Gelmedi" value={metrics.noShow} />
        <Metric label="Mazeretli" value={metrics.excused} />
        <Metric label="Eksik çıkış" value={metrics.missing} />
      </div>
      <div className="mt-5 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500 uppercase">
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
                  </span>
                </td>
                <td className="p-4 text-xs text-slate-600">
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

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
    </div>
  );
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
