"use client";

import type {
  ApiFailure,
  ApiSuccess,
  Employee,
  EmployeeDocument,
} from "@workforce/contracts";
import { Download, FilePlus2, FileText, RefreshCw, X } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";

import { PageHeader } from "@/components/ui/page-header";

type DocumentType = {
  id: string;
  name: string;
  requiresExpiry: boolean;
  reminderDays: number[];
};

type DocumentAction =
  { kind: "upload" } | { kind: "replace"; document: EmployeeDocument } | null;

export function DocumentManager({
  employees,
  initialEmployeeId,
  isOwner,
}: {
  employees: Employee[];
  initialEmployeeId?: string;
  isOwner: boolean;
}) {
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(
    initialEmployeeId &&
      employees.some((employee) => employee.id === initialEmployeeId)
      ? initialEmployeeId
      : (employees[0]?.id ?? ""),
  );
  const [documentTypes, setDocumentTypes] = useState<DocumentType[]>([]);
  const [documents, setDocuments] = useState<EmployeeDocument[]>([]);
  const [filter, setFilter] = useState<"ALL" | "EXPIRING" | "EXPIRED">("ALL");
  const [action, setAction] = useState<DocumentAction>(null);
  const [showTypeForm, setShowTypeForm] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const selectedEmployee = employees.find(
    (employee) => employee.id === selectedEmployeeId,
  );

  async function loadDocumentTypes() {
    const response = await fetch("/api/v1/document-types");
    const body = (await response.json()) as
      ApiSuccess<DocumentType[]> | ApiFailure;
    if (response.ok && "data" in body) setDocumentTypes(body.data);
  }

  async function loadDocuments(employeeId = selectedEmployeeId) {
    if (!employeeId) {
      setDocuments([]);
      return;
    }
    const response = await fetch(`/api/v1/employees/${employeeId}/documents`);
    const body = (await response.json()) as
      ApiSuccess<EmployeeDocument[]> | ApiFailure;
    if (response.ok && "data" in body) {
      setDocuments(body.data);
      return;
    }
    setDocuments([]);
    setError("Belge kayıtları yüklenemedi. Şube yetkinizi kontrol edin.");
  }

  useEffect(() => {
    let active = true;
    void fetch("/api/v1/document-types")
      .then((response) => response.json().then((body) => ({ response, body })))
      .then(({ response, body }) => {
        if (active && response.ok && "data" in body) {
          setDocumentTypes(body.data as DocumentType[]);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedEmployeeId) {
      return;
    }
    let active = true;
    void fetch(`/api/v1/employees/${selectedEmployeeId}/documents`)
      .then((response) => response.json().then((body) => ({ response, body })))
      .then(({ response, body }) => {
        if (!active) return;
        if (response.ok && "data" in body) {
          setDocuments(body.data as EmployeeDocument[]);
          return;
        }
        setDocuments([]);
        setError("Belge kayıtları yüklenemedi. Şube yetkinizi kontrol edin.");
      });
    return () => {
      active = false;
    };
  }, [selectedEmployeeId]);

  const visibleDocuments = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return documents.filter((document) => {
      if (filter === "ALL") return true;
      if (!document.expiresOn) return false;
      if (filter === "EXPIRED") return document.expiresOn < today;
      return (
        document.expiresOn >= today && document.expiresOn <= addDays(today, 30)
      );
    });
  }, [documents, filter]);

  async function submitDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedEmployeeId || !action) return;
    const form = new FormData(event.currentTarget);
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) {
      setError("PDF, JPEG veya PNG dosyası seçin.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Dosya boyutu 5 MB sınırını aşamaz.");
      return;
    }
    setPending(true);
    setError(null);
    const response = await fetch(
      action.kind === "upload"
        ? `/api/v1/employees/${selectedEmployeeId}/documents`
        : `/api/v1/employee-documents/${action.document.id}/replace`,
      { method: "POST", body: form },
    );
    const body = (await response.json()) as
      ApiSuccess<{ id: string }> | ApiFailure;
    setPending(false);
    if (!response.ok || !("data" in body)) {
      setError(documentErrorMessage(body));
      return;
    }
    setAction(null);
    setMessage(
      action.kind === "upload"
        ? "Belge güvenli olarak kaydedildi."
        : "Yeni belge sürümü kaydedildi; önceki sürüm geçmişte korundu.",
    );
    await loadDocuments();
  }

  async function createDocumentType(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const reminderDays = String(form.get("reminderDays") ?? "")
      .split(",")
      .map((item) => Number(item.trim()))
      .filter((item) => Number.isInteger(item) && item > 0 && item <= 365);
    setPending(true);
    setError(null);
    const response = await fetch("/api/v1/document-types", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: form.get("name"),
        requiresExpiry: form.get("requiresExpiry") === "on",
        reminderDays,
      }),
    });
    const body = (await response.json()) as
      ApiSuccess<{ id: string }> | ApiFailure;
    setPending(false);
    if (!response.ok || !("data" in body)) {
      setError(
        "Belge türü oluşturulamadı. Adı ve hatırlatma günlerini kontrol edin.",
      );
      return;
    }
    setShowTypeForm(false);
    setMessage("Belge türü oluşturuldu.");
    await loadDocumentTypes();
  }

  async function downloadDocument(document: EmployeeDocument, view = false) {
    setError(null);
    const response = await fetch(
      `/api/v1/employee-documents/${document.id}/download${view ? "?view=1" : ""}`,
    );
    const body = (await response.json()) as
      ApiSuccess<{ url: string; fileName: string }> | ApiFailure;
    if (
      !response.ok ||
      !("data" in body) ||
      !body.data.url.startsWith("https://")
    ) {
      setError("Belge indirilemedi. Yetkinizi veya bağlantınızı kontrol edin.");
      return;
    }
    window.open(body.data.url, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        action={
          isOwner ? (
            <button
              className="secondary-button"
              onClick={() => setShowTypeForm((value) => !value)}
              type="button"
            >
              {showTypeForm ? "Tür formunu kapat" : "Belge türü ekle"}
            </button>
          ) : undefined
        }
        description="Çalışan belgelerini sürüm geçmişiyle takip edin; dosya erişimi her indirmede yeniden yetkilendirilir."
        title="Çalışan belgeleri"
      />

      {message ? (
        <p
          className="surface-panel px-4 py-3 text-sm text-emerald-800"
          role="status"
        >
          {message}
        </p>
      ) : null}
      {error ? (
        <p
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
          role="alert"
        >
          {error}
        </p>
      ) : null}

      {showTypeForm ? (
        <form
          className="surface-panel grid gap-4 p-5 sm:grid-cols-2"
          onSubmit={createDocumentType}
        >
          <label className="grid gap-1.5 text-sm font-medium">
            Belge türü adı
            <input className="input" name="name" required />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Hatırlatma günleri
            <input
              className="input"
              defaultValue="30, 7, 1"
              inputMode="numeric"
              name="reminderDays"
              required
            />
          </label>
          <label className="flex items-center gap-2 text-sm font-medium sm:col-span-2">
            <input defaultChecked name="requiresExpiry" type="checkbox" /> Son
            kullanma tarihi zorunlu
          </label>
          <div className="flex gap-2 sm:col-span-2">
            <button className="primary-button" disabled={pending} type="submit">
              {pending ? "Kaydediliyor…" : "Belge türünü kaydet"}
            </button>
          </div>
        </form>
      ) : null}

      <section className="surface-panel p-5 sm:p-6">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto_auto] lg:items-end">
          <label className="grid gap-1.5 text-sm font-medium">
            Çalışan
            <select
              className="input"
              onChange={(event) => setSelectedEmployeeId(event.target.value)}
              value={selectedEmployeeId}
            >
              <option value="">Çalışan seçin</option>
              {employees.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.fullName}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Durum
            <select
              className="input"
              onChange={(event) =>
                setFilter(event.target.value as typeof filter)
              }
              value={filter}
            >
              <option value="ALL">Tümü</option>
              <option value="EXPIRING">30 gün içinde</option>
              <option value="EXPIRED">Süresi geçmiş</option>
            </select>
          </label>
          <button
            className="primary-button"
            disabled={!selectedEmployeeId || documentTypes.length === 0}
            onClick={() => setAction({ kind: "upload" })}
            type="button"
          >
            <FilePlus2 aria-hidden="true" size={17} /> Belge yükle
          </button>
        </div>
        {!documentTypes.length ? (
          <p className="mt-3 text-sm text-slate-500">
            Belge yüklemek için önce bir belge türü tanımlayın.
          </p>
        ) : null}
      </section>

      <section
        aria-label="Belge listesi"
        className="surface-panel overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-semibold text-ink">
              {selectedEmployee?.fullName ?? "Çalışan seçin"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Dosya yolu gösterilmeden belge geçmişi.
            </p>
          </div>
          <FileText aria-hidden="true" className="text-accent" size={20} />
        </div>
        {visibleDocuments.length ? (
          <div className="divide-y divide-line">
            {visibleDocuments.map((document) => (
              <article
                className="grid gap-3 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-6"
                key={document.id}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold text-ink">
                      {document.displayName}
                    </p>
                    <StatusChip status={document.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {document.documentTypeName} · Sürüm {document.version}
                    {document.expiresOn
                      ? ` · ${formatExpiry(document.expiresOn)}`
                      : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    className="action-button"
                    onClick={() => void downloadDocument(document, true)}
                    type="button"
                  >
                    Görüntüle
                  </button>
                  <button
                    className="action-button"
                    onClick={() => void downloadDocument(document)}
                    type="button"
                  >
                    <Download aria-hidden="true" size={15} /> İndir
                  </button>
                  {document.status === "CURRENT" ? (
                    <button
                      className="action-button"
                      onClick={() => setAction({ kind: "replace", document })}
                      type="button"
                    >
                      <RefreshCw aria-hidden="true" size={15} /> Yeni sürüm
                    </button>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="px-5 py-10 text-center text-sm text-slate-500">
            Bu seçimde gösterilecek belge yok.
          </p>
        )}
      </section>

      {action ? (
        <DocumentDialog
          action={action}
          documentTypes={documentTypes}
          onClose={() => setAction(null)}
          onSubmit={submitDocument}
          pending={pending}
        />
      ) : null}
    </div>
  );
}

function DocumentDialog({
  action,
  documentTypes,
  onClose,
  onSubmit,
  pending,
}: {
  action: Exclude<DocumentAction, null>;
  documentTypes: DocumentType[];
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  pending: boolean;
}) {
  const replacement = action.kind === "replace";
  return (
    <div
      aria-modal="true"
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/60 p-4"
      role="dialog"
      aria-labelledby="document-dialog-title"
    >
      <form
        className="w-full max-w-xl rounded-2xl bg-white p-5 shadow-2xl dark:bg-slate-900"
        onSubmit={onSubmit}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold" id="document-dialog-title">
              {replacement ? "Yeni belge sürümü" : "Belge yükle"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              PDF, JPEG veya PNG · en fazla 5 MB
            </p>
          </div>
          <button
            aria-label="Pencereyi kapat"
            className="icon-button"
            onClick={onClose}
            type="button"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {replacement ? null : (
            <label className="grid gap-1.5 text-sm font-medium">
              Belge türü
              <select className="input" name="documentTypeId" required>
                {documentTypes.map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.name}
                    {type.requiresExpiry ? " (süreli)" : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="grid gap-1.5 text-sm font-medium">
            Görünen ad
            <input
              className="input"
              defaultValue={replacement ? action.document.displayName : ""}
              name="displayName"
              required
            />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Düzenlenme tarihi
            <input
              className="input"
              defaultValue={replacement ? (action.document.issuedOn ?? "") : ""}
              name="issuedOn"
              type="date"
            />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Son kullanma tarihi
            <input
              className="input"
              defaultValue={
                replacement ? (action.document.expiresOn ?? "") : ""
              }
              name="expiresOn"
              type="date"
            />
          </label>
          <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
            Dosya
            <input
              accept="application/pdf,image/jpeg,image/png"
              className="input"
              name="file"
              required
              type="file"
            />
          </label>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <button className="primary-button" disabled={pending} type="submit">
            {pending
              ? "Yükleniyor…"
              : replacement
                ? "Yeni sürümü kaydet"
                : "Belgeyi yükle"}
          </button>
          <button className="secondary-button" onClick={onClose} type="button">
            Vazgeç
          </button>
        </div>
      </form>
    </div>
  );
}

function StatusChip({ status }: { status: EmployeeDocument["status"] }) {
  return (
    <span
      className={
        status === "CURRENT"
          ? "rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/45 dark:text-emerald-200"
          : "rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-200"
      }
    >
      {status === "CURRENT" ? "Geçerli" : "Eski sürüm"}
    </span>
  );
}

function addDays(date: string, amount: number) {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + amount);
  return value.toISOString().slice(0, 10);
}
function formatExpiry(date: string) {
  return `Son kullanım: ${new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short" }).format(new Date(`${date}T12:00:00Z`))}`;
}
function documentErrorMessage(body: ApiFailure | ApiSuccess<unknown>) {
  if ("error" in body && body.error.code === "RATE_LIMITED")
    return "Çok fazla deneme yapıldı. Bir dakika sonra tekrar deneyin.";
  if ("error" in body && body.error.code === "FORBIDDEN")
    return "Bu çalışan için belge işlemine yetkiniz yok.";
  return "İşlem tamamlanamadı. Dosya türünü, boyutunu ve tarihleri kontrol edin.";
}
