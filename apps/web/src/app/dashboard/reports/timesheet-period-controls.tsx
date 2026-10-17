"use client";

import type {
  MembershipRole,
  TimesheetClosurePreview,
  TimesheetReport,
} from "@workforce/contracts";
import { AlertTriangle, Check, LockKeyhole, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

const blockerLabels = {
  MISSING_CHECKOUT: "Eksik çıkış",
  PENDING_CORRECTION: "Bekleyen düzeltme",
  PENDING_LEAVE: "Bekleyen izin",
} as const;

export function TimesheetPeriodControls({
  branchName,
  preview,
  report,
  role,
}: {
  branchName: string | null;
  preview: TimesheetClosurePreview | null;
  report: TimesheetReport;
  role: MembershipRole;
}) {
  const router = useRouter();
  const [confirmingClose, setConfirmingClose] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (!preview || !branchName) {
    return (
      <section
        aria-label="Puantaj dönemi"
        className="surface-panel border-dashed p-5"
      >
        <div className="flex items-start gap-3">
          <LockKeyhole
            aria-hidden="true"
            className="mt-0.5 text-muted"
            size={20}
          />
          <div>
            <h2 className="font-semibold text-ink">Puantaj dönemi</h2>
            <p className="mt-1 max-w-2xl text-sm text-muted">
              Bir şube ve tam takvim ayı seçtiğinizde dönemi kontrol edip
              kapatabilirsiniz.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const closed = preview.status === "CLOSED";
  const monthLabel = new Intl.DateTimeFormat("tr-TR", {
    month: "long",
    year: "numeric",
    timeZone: "Europe/Istanbul",
  }).format(new Date(`${preview.periodMonth}T12:00:00+03:00`));

  async function closePeriod() {
    setPending(true);
    setMessage(null);
    try {
      const response = await fetch("/api/v1/timesheet-periods/close", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          branchId: preview!.branchId,
          periodMonth: preview!.periodMonth,
        }),
      });
      if (!response.ok) throw new Error(await responseCode(response));
      setMessage(
        "Dönem kapatıldı. Rapor artık sabit snapshot verisini kullanıyor.",
      );
      setConfirmingClose(false);
      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error && error.message === "TIMESHEET_BLOCKED"
          ? "Dönem kapatılamadı. Engelleri giderip yeniden deneyin."
          : "Dönem kapatılamadı. Sayfayı yenileyip yeniden deneyin.",
      );
    } finally {
      setPending(false);
    }
  }

  async function reopenPeriod() {
    if (!report.period || reason.trim().length < 10) return;
    setPending(true);
    setMessage(null);
    try {
      const response = await fetch(
        `/api/v1/timesheet-periods/${report.period.id}/reopen`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ reason }),
        },
      );
      if (!response.ok) throw new Error(await responseCode(response));
      setMessage(
        "Dönem yeniden açıldı. Yapılan değişiklikler audit kaydına alınır.",
      );
      setReopening(false);
      setReason("");
      router.refresh();
    } catch {
      setMessage(
        "Dönem yeniden açılamadı. Yetkinizi ve bağlantınızı kontrol edin.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <section
      aria-label="Puantaj dönemi"
      className="surface-panel overflow-hidden"
    >
      <div className="grid md:grid-cols-[minmax(190px,0.7fr)_minmax(260px,1fr)_minmax(260px,0.9fr)]">
        <div className="border-b border-line bg-brand px-5 py-5 text-white md:border-r md:border-b-0">
          <p className="text-sm font-medium text-blue-100">{branchName}</p>
          <h2 className="mt-1 text-xl font-semibold capitalize">
            {monthLabel}
          </h2>
          <p className="mt-3 text-xs text-blue-100">
            Takvim ayı · Europe/Istanbul
          </p>
        </div>

        <div className="border-b border-line px-5 py-5 md:border-r md:border-b-0">
          <div className="flex items-center gap-2">
            <span
              className={`grid size-8 place-items-center rounded-full ${
                closed
                  ? "bg-blue-100 text-brand dark:bg-blue-950/60 dark:text-blue-200"
                  : "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-200"
              }`}
            >
              {closed ? <LockKeyhole size={16} /> : <AlertTriangle size={16} />}
            </span>
            <div>
              <p className="font-semibold text-ink">
                {closed ? "Dönem kapalı" : "Dönem açık"}
              </p>
              <p className="text-xs text-muted">
                {closed
                  ? `Snapshot sürümü ${preview.currentVersion}`
                  : "Veriler hâlâ değişebilir"}
              </p>
            </div>
          </div>
          <p className="mt-4 text-sm text-muted">
            {closed
              ? "Rapor ve CSV, kapatıldığı andaki sabit değerlerden üretilir."
              : preview.canClose
                ? "Kontroller tamam. Bu ay değişmez bir puantaj sürümüne dönüştürülebilir."
                : "Kapatmadan önce aşağıdaki kayıtları tamamlayın."}
          </p>
          {preview.blockers.length ? (
            <ul
              className="mt-3 flex flex-wrap gap-2"
              aria-label="Kapatma engelleri"
            >
              {preview.blockers.map((blocker) => (
                <li
                  className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
                  key={blocker.type}
                >
                  {blockerLabels[blocker.type]} · {blocker.count}
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="px-5 py-5">
          {closed ? (
            role === "OWNER" ? (
              reopening ? (
                <div>
                  <label
                    className="field-label"
                    htmlFor="timesheet-reopen-reason"
                  >
                    Yeniden açma gerekçesi
                  </label>
                  <textarea
                    className="field-input min-h-24 py-3"
                    id="timesheet-reopen-reason"
                    onChange={(event) => setReason(event.target.value)}
                    placeholder="En az 10 karakter"
                    value={reason}
                  />
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      className="primary-button"
                      disabled={pending || reason.trim().length < 10}
                      onClick={() => void reopenPeriod()}
                      type="button"
                    >
                      <RotateCcw aria-hidden="true" size={16} />
                      Yeniden aç
                    </button>
                    <button
                      className="secondary-button"
                      disabled={pending}
                      onClick={() => setReopening(false)}
                      type="button"
                    >
                      Vazgeç
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  className="secondary-button w-full"
                  onClick={() => setReopening(true)}
                  type="button"
                >
                  <RotateCcw aria-hidden="true" size={16} />
                  Dönemi yeniden aç
                </button>
              )
            ) : (
              <p className="text-sm text-muted">
                Kapalı dönemi yalnızca işletme sahibi yeniden açabilir.
              </p>
            )
          ) : confirmingClose ? (
            <div>
              <p className="text-sm font-semibold text-ink">
                Bu sürümü sabitlemek istiyor musunuz?
              </p>
              <p className="mt-1 text-xs text-muted">
                Sonraki değişiklikler için owner dönemi gerekçeyle açmalıdır.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  className="primary-button"
                  disabled={pending}
                  onClick={() => void closePeriod()}
                  type="button"
                >
                  <Check aria-hidden="true" size={16} />
                  Dönemi kapat
                </button>
                <button
                  className="secondary-button"
                  disabled={pending}
                  onClick={() => setConfirmingClose(false)}
                  type="button"
                >
                  Vazgeç
                </button>
              </div>
            </div>
          ) : (
            <button
              className="primary-button w-full"
              disabled={!preview.canClose || pending}
              onClick={() => setConfirmingClose(true)}
              type="button"
            >
              <LockKeyhole aria-hidden="true" size={16} />
              Kapatmayı hazırla
            </button>
          )}
          {message ? (
            <p
              aria-live="polite"
              className="mt-3 text-xs text-muted"
              role="status"
            >
              {message}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}

async function responseCode(response: Response) {
  const body = (await response.json().catch(() => null)) as {
    error?: { code?: string };
  } | null;
  return body?.error?.code ?? "UNKNOWN";
}
