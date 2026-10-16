import Link from "next/link";
import { ArrowUpRight, ClockAlert } from "lucide-react";

import type { NoShowAlertItem } from "@/lib/dashboard/no-show-alerts";

export function NoShowAlertList({ alerts }: { alerts: NoShowAlertItem[] }) {
  return (
    <section
      aria-label="Giriş beklenenler"
      className="surface-panel overflow-hidden"
    >
      <div className="flex flex-col gap-3 border-b border-line px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <div className="flex items-center gap-2">
            <ClockAlert aria-hidden="true" className="text-warning" size={19} />
            <h2 className="font-semibold text-ink">Giriş beklenenler</h2>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Vardiya başlangıcı ve gecikme toleransı geçtiği halde giriş
            yapmayanlar.
          </p>
        </div>
        <Link
          className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-accent hover:text-brand"
          href="/dashboard/schedule"
        >
          Vardiya planını aç
          <ArrowUpRight aria-hidden="true" size={16} />
        </Link>
      </div>
      {alerts.length ? (
        <div className="divide-y divide-line">
          {alerts.map((alert) => (
            <article
              className="grid gap-2 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center sm:gap-6 sm:px-6"
              key={alert.id}
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">
                  {alert.employeeName}
                </p>
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {alert.branchName}
                </p>
              </div>
              <div className="text-sm sm:text-right">
                <span className="text-xs text-slate-500">Planlanan </span>
                <time
                  className="font-semibold tabular-nums"
                  dateTime={alert.plannedStartAt ?? undefined}
                >
                  {alert.plannedTime}
                </time>
              </div>
              <span className="w-fit rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold tabular-nums text-amber-800 dark:bg-amber-950/45 dark:text-amber-200">
                {alert.delayMinutes} dk gecikti
              </span>
            </article>
          ))}
        </div>
      ) : (
        <p className="px-5 py-8 text-center text-sm text-slate-500 sm:px-6">
          Şu anda giriş beklenen çalışan yok.
        </p>
      )}
    </section>
  );
}
