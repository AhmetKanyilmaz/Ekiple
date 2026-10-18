import Link from "next/link";
import { ArrowUpRight, FileWarning } from "lucide-react";

import type { ExpiringDocumentItem } from "@/lib/dashboard/expiring-documents";

export function ExpiringDocumentsList({
  documents,
}: {
  documents: ExpiringDocumentItem[];
}) {
  return (
    <section
      aria-label="Süresi yaklaşan belgeler"
      className="surface-panel overflow-hidden"
    >
      <div className="flex flex-col gap-3 border-b border-line px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <div className="flex items-center gap-2">
            <FileWarning
              aria-hidden="true"
              className="text-warning"
              size={19}
            />
            <h2 className="font-semibold text-ink">Belge süreleri</h2>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Süresi geçen veya yaklaşan çalışan belgeleri.
          </p>
        </div>
        <Link
          className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-accent hover:text-brand"
          href="/dashboard/documents"
        >
          Belgeleri yönet
          <ArrowUpRight aria-hidden="true" size={16} />
        </Link>
      </div>
      {documents.length ? (
        <div className="divide-y divide-line">
          {documents.map((document) => (
            <article
              className="grid gap-2 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center sm:gap-6 sm:px-6"
              key={document.documentId}
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">
                  {document.employeeName}
                </p>
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {document.documentTypeName}
                </p>
              </div>
              <time
                className="text-sm font-medium text-slate-600 sm:text-right"
                dateTime={document.expiresOn}
              >
                {new Intl.DateTimeFormat("tr-TR", {
                  day: "numeric",
                  month: "short",
                  timeZone: "Europe/Istanbul",
                }).format(new Date(`${document.expiresOn}T12:00:00Z`))}
              </time>
              <span
                className={`w-fit rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums ${
                  document.status === "EXPIRED"
                    ? "bg-rose-100 text-rose-800 dark:bg-rose-950/45 dark:text-rose-200"
                    : "bg-amber-100 text-amber-800 dark:bg-amber-950/45 dark:text-amber-200"
                }`}
              >
                {document.status === "EXPIRED"
                  ? `${Math.abs(document.daysRemaining)} gün geçti`
                  : `${document.daysRemaining} gün kaldı`}
              </span>
            </article>
          ))}
        </div>
      ) : (
        <p className="px-5 py-8 text-center text-sm text-slate-500 sm:px-6">
          Yaklaşan veya geçmiş belge süresi bulunmuyor.
        </p>
      )}
    </section>
  );
}
