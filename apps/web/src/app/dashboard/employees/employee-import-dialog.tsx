"use client";

import type {
  ApiFailure,
  ApiSuccess,
  EmployeeImportCommitResult,
  EmployeeImportPreview,
} from "@workforce/contracts";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from "lucide-react";
import { ChangeEvent, useEffect, useState } from "react";

type ImportPhase =
  "SELECT" | "PREVIEWING" | "REVIEW" | "COMMITTING" | "COMPLETE";

export function EmployeeImportDialog({
  onClose,
  onComplete,
}: {
  onClose: () => void;
  onComplete: () => void;
}) {
  const [phase, setPhase] = useState<ImportPhase>("SELECT");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<EmployeeImportPreview | null>(null);
  const [result, setResult] = useState<EmployeeImportCommitResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && phase !== "COMMITTING") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose, phase]);

  function selectFile(event: ChangeEvent<HTMLInputElement>) {
    setFile(event.target.files?.[0] ?? null);
    setPreview(null);
    setResult(null);
    setError(null);
    setPhase("SELECT");
  }

  async function createPreview() {
    if (!file) return;
    setPhase("PREVIEWING");
    setError(null);
    const formData = new FormData();
    formData.set("file", file);
    try {
      const response = await fetch("/api/v1/employees/import/preview", {
        method: "POST",
        body: formData,
      });
      const body = (await response.json()) as
        ApiFailure | ApiSuccess<EmployeeImportPreview>;
      if (!response.ok || !("data" in body)) {
        setError(uploadErrorMessage(body));
        setPhase("SELECT");
        return;
      }
      setPreview(body.data);
      setPhase("REVIEW");
    } catch {
      setError(
        "Dosya kontrol edilemedi. Bağlantınızı kontrol edip tekrar deneyin.",
      );
      setPhase("SELECT");
    }
  }

  async function commitImport() {
    if (!file || !preview?.canCommit) return;
    setPhase("COMMITTING");
    setError(null);
    const formData = new FormData();
    formData.set("file", file);
    formData.set("contentHash", preview.contentHash);
    try {
      const response = await fetch("/api/v1/employees/import/commit", {
        method: "POST",
        body: formData,
      });
      const body = (await response.json()) as
        ApiFailure | ApiSuccess<EmployeeImportCommitResult>;
      if (!response.ok || !("data" in body)) {
        setError(uploadErrorMessage(body));
        setPhase("REVIEW");
        return;
      }
      setResult(body.data);
      setPhase("COMPLETE");
      onComplete();
    } catch {
      setError(
        "İçe aktarma sonucu alınamadı. Aynı dosyayı tekrar gönderirseniz çalışanlar yinelenmez.",
      );
      setPhase("REVIEW");
    }
  }

  return (
    <div
      aria-labelledby="employee-import-title"
      aria-modal="true"
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-[2px]"
      role="dialog"
    >
      <section className="my-auto w-full max-w-4xl overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl">
        <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-5 sm:px-8">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-accent">
              <FileSpreadsheet aria-hidden="true" size={20} strokeWidth={1.8} />
            </span>
            <div>
              <h2
                className="text-xl font-semibold tracking-[-0.02em] text-ink"
                id="employee-import-title"
              >
                Çalışanları içe aktar
              </h2>
              <p className="mt-1 text-sm leading-6 text-muted">
                En fazla 500 çalışanı, tarihçeli şube atamasıyla birlikte
                CSV’den ekleyin.
              </p>
            </div>
          </div>
          <button
            aria-label="İçe aktarma penceresini kapat"
            className="icon-button"
            disabled={phase === "COMMITTING"}
            onClick={onClose}
            type="button"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </header>

        <div className="max-h-[72vh] overflow-y-auto px-6 py-6 sm:px-8">
          {phase === "COMPLETE" && result ? (
            <CompleteState result={result} />
          ) : (
            <>
              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
                <label>
                  <span className="field-label">CSV dosyası</span>
                  <input
                    accept=".csv,text/csv"
                    aria-describedby="employee-import-help"
                    className="field-input h-auto cursor-pointer py-2 file:mr-3 file:rounded-md file:border-0 file:bg-brand-soft file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-accent"
                    disabled={phase === "PREVIEWING" || phase === "COMMITTING"}
                    onChange={selectFile}
                    type="file"
                  />
                </label>
                <a
                  className="secondary-button"
                  download
                  href="/api/v1/employees/import/template"
                >
                  <Download aria-hidden="true" size={16} />
                  Şablonu indir
                </a>
              </div>
              <p
                className="mt-2 text-xs leading-5 text-muted"
                id="employee-import-help"
              >
                UTF-8 CSV, en fazla 2 MB. E-posta ve pozisyon boş bırakılabilir;
                şube adı sistemdeki adla eşleşmelidir.
              </p>

              {error ? (
                <div
                  className="mt-5 flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
                  role="alert"
                >
                  <AlertTriangle
                    aria-hidden="true"
                    className="mt-0.5 shrink-0"
                    size={18}
                  />
                  <span>{error}</span>
                </div>
              ) : null}

              {(phase === "REVIEW" || phase === "COMMITTING") && preview ? (
                <PreviewState preview={preview} />
              ) : (
                <div className="mt-6 rounded-xl border border-dashed border-line bg-canvas/60 px-5 py-8 text-center">
                  <Upload
                    aria-hidden="true"
                    className="mx-auto text-muted"
                    size={24}
                    strokeWidth={1.6}
                  />
                  <p className="mt-3 text-sm font-medium text-ink">
                    {file
                      ? file.name
                      : "Önce hazırladığınız CSV dosyasını seçin"}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    Kontrol aşamasında hiçbir çalışan kaydı oluşturulmaz.
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        <footer className="flex flex-col-reverse gap-3 border-t border-line bg-canvas/50 px-6 py-4 sm:flex-row sm:items-center sm:justify-end sm:px-8">
          {phase === "COMPLETE" ? (
            <button className="primary-button" onClick={onClose} type="button">
              Tamamla
            </button>
          ) : (
            <>
              <button
                className="secondary-button"
                disabled={phase === "COMMITTING"}
                onClick={onClose}
                type="button"
              >
                Vazgeç
              </button>
              {phase === "REVIEW" || phase === "COMMITTING" ? (
                <button
                  className="primary-button"
                  disabled={!preview?.canCommit || phase === "COMMITTING"}
                  onClick={commitImport}
                  type="button"
                >
                  {phase === "COMMITTING"
                    ? "Aktarılıyor…"
                    : "İçe aktarmayı onayla"}
                </button>
              ) : (
                <button
                  className="primary-button"
                  disabled={!file || phase === "PREVIEWING"}
                  onClick={createPreview}
                  type="button"
                >
                  {phase === "PREVIEWING"
                    ? "Kontrol ediliyor…"
                    : "Dosyayı kontrol et"}
                </button>
              )}
            </>
          )}
        </footer>
      </section>
    </div>
  );
}

function PreviewState({ preview }: { preview: EmployeeImportPreview }) {
  return (
    <div className="mt-6 space-y-5">
      <div className="grid grid-cols-3 gap-3">
        <SummaryMetric label="Toplam" value={preview.counts.totalRows} />
        <SummaryMetric label="Hazır" value={preview.counts.validRows} />
        <SummaryMetric label="Hatalı" value={preview.counts.errorRows} />
      </div>
      {preview.canCommit ? (
        <div className="flex items-center gap-3 rounded-xl border border-blue-200 bg-brand-soft p-4 text-sm text-accent">
          <CheckCircle2 aria-hidden="true" size={19} />
          <strong>{preview.counts.validRows} satır aktarılmaya hazır</strong>
        </div>
      ) : (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/35 dark:text-amber-200">
          Hatalı satırları CSV dosyanızda düzeltip dosyayı yeniden seçin. Hiçbir
          kayıt henüz oluşturulmadı.
        </div>
      )}
      {preview.issues.length > 0 ? (
        <div className="overflow-hidden rounded-xl border border-line">
          <div className="overflow-x-auto">
            <table
              aria-label="CSV doğrulama sonuçları"
              className="w-full min-w-[620px] text-left text-sm"
            >
              <thead className="bg-canvas text-xs font-semibold text-muted">
                <tr>
                  <th className="px-4 py-3">Satır</th>
                  <th className="px-4 py-3">Alan</th>
                  <th className="px-4 py-3">Durum</th>
                  <th className="px-4 py-3">Açıklama</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {preview.issues.map((issue, index) => (
                  <tr key={`${issue.rowNumber}-${issue.code}-${index}`}>
                    <td className="px-4 py-3 tabular-nums">
                      {issue.rowNumber ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-muted">
                      {issue.field ?? "Dosya"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          issue.severity === "ERROR"
                            ? "rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700"
                            : "rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800"
                        }
                      >
                        {issue.severity === "ERROR" ? "Hata" : "Uyarı"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {issue.message}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function CompleteState({ result }: { result: EmployeeImportCommitResult }) {
  return (
    <div className="mx-auto max-w-lg py-10 text-center">
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand-soft text-accent">
        <CheckCircle2 aria-hidden="true" size={28} strokeWidth={1.8} />
      </span>
      <h3 className="mt-5 text-xl font-semibold text-ink">
        {result.importedEmployees} çalışan içe aktarıldı
      </h3>
      <p className="mt-2 text-sm leading-6 text-muted">
        {result.importedAssignments} tarihçeli şube ataması oluşturuldu.
        {result.idempotent
          ? " Bu dosya daha önce işlendiği için yinelenen kayıt oluşturulmadı."
          : " Çalışan listesi güncellendi."}
      </p>
    </div>
  );
}

function SummaryMetric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">
        {value}
      </p>
    </div>
  );
}

function uploadErrorMessage(body: ApiFailure | object) {
  if (!("error" in body)) return "İşlem tamamlanamadı. Tekrar deneyin.";
  const failure = body as ApiFailure;
  if (failure.error.code === "CONFLICT") {
    return "Dosya önizlemeden sonra değişti. Dosyayı yeniden kontrol edin.";
  }
  if (failure.error.code === "FORBIDDEN") {
    return "Bu işlem için şube veya rol yetkiniz bulunmuyor.";
  }
  if (failure.error.code === "INVALID_REQUEST") {
    return "Dosya geçerli değil. CSV biçimini ve satırları kontrol edin.";
  }
  return "İşlem tamamlanamadı. Tekrar deneyin.";
}
