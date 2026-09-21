"use client";

import type {
  ApiFailure,
  ApiSuccess,
  Branch,
  Employee,
  ShiftAssignment,
  ShiftTemplate,
} from "@workforce/contracts";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

export function ScheduleManager({
  branches,
  employees,
  templates,
  shifts,
  from,
  to,
  previous,
  next,
  view,
  isOwner,
}: {
  branches: Branch[];
  employees: Employee[];
  templates: ShiftTemplate[];
  shifts: ShiftAssignment[];
  from: string;
  to: string;
  previous: string;
  next: string;
  view: "week" | "month";
  isOwner: boolean;
}) {
  const router = useRouter();
  const [panel, setPanel] = useState<"shift" | "template" | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function createTemplate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await request(
      "/api/v1/shift-templates",
      "POST",
      {
        branchId: form.get("branchId") || null,
        name: form.get("name"),
        startTime: form.get("startTime"),
        endTime: form.get("endTime"),
        expectedBreakMinutes: Number(form.get("expectedBreakMinutes")),
        lateToleranceMinutes: Number(form.get("lateToleranceMinutes")),
        earlyDepartureToleranceMinutes: Number(
          form.get("earlyDepartureToleranceMinutes"),
        ),
      },
      "Vardiya şablonu oluşturuldu.",
    );
    setPanel(null);
  }

  async function createShifts(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const templateId = String(form.get("templateId") ?? "");
    const assignments = form.getAll("employeeIds").map((employeeId) => ({
      employeeId,
      branchId: form.get("branchId"),
      plannedLocalDate: form.get("plannedLocalDate"),
      ...(templateId
        ? { templateId }
        : { startTime: form.get("startTime"), endTime: form.get("endTime") }),
      expectedBreakMinutes: Number(form.get("expectedBreakMinutes")),
      lateToleranceMinutes: Number(form.get("lateToleranceMinutes")),
      earlyDepartureToleranceMinutes: Number(
        form.get("earlyDepartureToleranceMinutes"),
      ),
      createSupportAssignment: form.get("createSupportAssignment") === "on",
    }));
    if (assignments.length === 0) {
      setMessage("En az bir çalışan seçin.");
      return;
    }
    const result = await request<{ status: string }[]>(
      "/api/v1/shifts/bulk",
      "POST",
      { assignments },
      "",
    );
    if (result) {
      const created = result.filter((item) => item.status === "CREATED").length;
      setMessage(
        `${created} vardiya oluşturuldu${created < result.length ? `, ${result.length - created} kayıt çakışma veya yetki nedeniyle atlandı.` : "."}`,
      );
      setPanel(null);
    }
  }

  async function cancelShift(shift: ShiftAssignment) {
    await request(
      `/api/v1/shifts/${shift.id}`,
      "DELETE",
      undefined,
      "Vardiya iptal edildi.",
    );
  }

  async function toggleTemplate(template: ShiftTemplate) {
    await request(
      `/api/v1/shift-templates/${template.id}`,
      "PATCH",
      { isActive: !template.isActive },
      template.isActive ? "Şablon pasife alındı." : "Şablon aktifleştirildi.",
    );
  }

  async function request<T = unknown>(
    url: string,
    method: string,
    body: unknown,
    success: string,
  ): Promise<T | null> {
    setPending(true);
    setMessage(null);
    const response = await fetch(url, {
      method,
      headers: { "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const result = (await response.json()) as ApiSuccess<T> | ApiFailure;
    setPending(false);
    if (!response.ok) {
      setMessage(
        "İşlem tamamlanamadı. Şube yetkisini, tarihleri ve olası vardiya çakışmalarını kontrol edin.",
      );
      return null;
    }
    if (success) setMessage(success);
    router.refresh();
    return "data" in result ? result.data : null;
  }

  const days = dateRange(from, to);
  return (
    <div>
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p className="text-sm font-semibold text-emerald-700">PLANLAMA</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">
            Vardiya planı
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Planlanan çalışma ile gerçekleşen devam kayıtlarını birbirinden
            bağımsız yönetin.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className="action-button"
            onClick={() => setPanel("template")}
            type="button"
          >
            + Şablon
          </button>
          <button
            className="h-10 rounded-lg bg-[#12372a] px-4 text-sm font-semibold text-white"
            onClick={() => setPanel("shift")}
            type="button"
          >
            + Vardiya ata
          </button>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3">
        <div className="flex gap-1">
          <Link
            className="action-button"
            href={`/dashboard/schedule?view=${view}&date=${previous}`}
          >
            ← Önceki
          </Link>
          <Link
            className="action-button"
            href={`/dashboard/schedule?view=${view}&date=${next}`}
          >
            Sonraki →
          </Link>
        </div>
        <p className="text-sm font-semibold">
          {formatDate(from)} – {formatDate(to)}
        </p>
        <div className="flex gap-1">
          <Link
            className="action-button"
            href={`/dashboard/schedule?view=week&date=${from}`}
          >
            Hafta
          </Link>
          <Link
            className="action-button"
            href={`/dashboard/schedule?view=month&date=${from}`}
          >
            Ay
          </Link>
        </div>
      </div>
      {message ? (
        <p
          className="mt-4 rounded-xl border border-slate-200 bg-white p-3 text-sm"
          role="status"
        >
          {message}
        </p>
      ) : null}
      {panel === "template" ? (
        <TemplateForm
          branches={branches}
          isOwner={isOwner}
          onSubmit={createTemplate}
          pending={pending}
        />
      ) : null}
      {panel === "shift" ? (
        <ShiftForm
          branches={branches}
          employees={employees}
          onSubmit={createShifts}
          pending={pending}
          templates={templates.filter((template) => template.isActive)}
        />
      ) : null}
      <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div
          className={`grid ${view === "week" ? "md:grid-cols-7" : "sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7"}`}
        >
          {days.map((day) => {
            const rows = shifts.filter(
              (shift) => shift.plannedLocalDate === day,
            );
            return (
              <div
                className="min-h-36 border-b border-r border-slate-100 p-3"
                key={day}
              >
                <p className="text-xs font-semibold text-slate-500">
                  {dayLabel(day)}
                </p>
                <div className="mt-2 space-y-2">
                  {rows.map((shift) => (
                    <article
                      className={`rounded-lg p-2 text-xs ${shift.status === "CANCELLED" ? "bg-slate-100 text-slate-400 line-through" : "bg-emerald-50 text-emerald-950"}`}
                      key={shift.id}
                    >
                      <p className="font-semibold">{shift.employeeName}</p>
                      <p className="mt-1">
                        {shift.plan.startTime.slice(0, 5)}–
                        {shift.plan.endTime.slice(0, 5)} · {shift.branchName}
                      </p>
                      {shift.status === "SCHEDULED" ? (
                        <button
                          className="mt-2 font-semibold text-red-700"
                          onClick={() => cancelShift(shift)}
                          type="button"
                        >
                          İptal et
                        </button>
                      ) : null}
                    </article>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>
      <section className="mt-6">
        <h2 className="text-lg font-semibold">Vardiya şablonları</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {templates.map((template) => (
            <article
              className="rounded-xl border border-slate-200 bg-white p-4"
              key={template.id}
            >
              <div className="flex justify-between gap-3">
                <div>
                  <h3 className="font-semibold">{template.name}</h3>
                  <p className="mt-1 text-sm text-slate-500">
                    {template.startTime}–{template.endTime}
                    {template.isOvernight ? " · Ertesi gün" : ""}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {template.branchName ?? "Tüm organizasyon"} ·{" "}
                    {template.expectedBreakMinutes} dk mola
                  </p>
                </div>
                <button
                  className="text-xs font-semibold text-slate-500"
                  onClick={() => toggleTemplate(template)}
                  type="button"
                >
                  {template.isActive ? "Pasife al" : "Aktifleştir"}
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

function TemplateForm({
  branches,
  isOwner,
  onSubmit,
  pending,
}: {
  branches: Branch[];
  isOwner: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  pending: boolean;
}) {
  return (
    <form
      className="mt-5 rounded-2xl border border-emerald-200 bg-white p-5"
      onSubmit={onSubmit}
    >
      <h2 className="font-semibold">Yeni vardiya şablonu</h2>
      <div className="mt-4 grid gap-3 md:grid-cols-3">
        <Field name="name" label="Şablon adı" required />
        <BranchSelect branches={branches} allowGlobal={isOwner} />
        <Field name="startTime" label="Başlangıç" type="time" required />
        <Field name="endTime" label="Bitiş" type="time" required />
        <Field
          name="expectedBreakMinutes"
          label="Mola (dk)"
          type="number"
          defaultValue="0"
        />
        <Field
          name="lateToleranceMinutes"
          label="Geç toleransı (dk)"
          type="number"
          defaultValue="0"
        />
        <Field
          name="earlyDepartureToleranceMinutes"
          label="Erken çıkış toleransı (dk)"
          type="number"
          defaultValue="0"
        />
      </div>
      <button
        className="mt-4 rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        disabled={pending}
        type="submit"
      >
        Şablonu kaydet
      </button>
    </form>
  );
}
function ShiftForm({
  branches,
  employees,
  templates,
  onSubmit,
  pending,
}: {
  branches: Branch[];
  employees: Employee[];
  templates: ShiftTemplate[];
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  pending: boolean;
}) {
  return (
    <form
      className="mt-5 rounded-2xl border border-emerald-200 bg-white p-5"
      onSubmit={onSubmit}
    >
      <h2 className="font-semibold">Toplu vardiya atama</h2>
      <p className="mt-1 text-sm text-slate-500">
        Bir veya daha fazla çalışan seçebilirsiniz.
      </p>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <fieldset className="max-h-52 overflow-auto rounded-xl border border-slate-200 p-3">
          <legend className="px-1 text-sm font-medium">Çalışanlar</legend>
          {employees.map((employee) => (
            <label
              className="flex items-center gap-2 py-1.5 text-sm"
              key={employee.id}
            >
              <input name="employeeIds" type="checkbox" value={employee.id} />
              {employee.fullName} · {employee.employeeNumber}
            </label>
          ))}
        </fieldset>
        <div className="grid gap-3 sm:grid-cols-2">
          <BranchSelect branches={branches} />
          <label>
            <span className="field-label">Şablon</span>
            <select className="field-input" name="templateId">
              <option value="">Özel saat</option>
              {templates.map((template) => (
                <option key={template.id} value={template.id}>
                  {template.name} · {template.startTime}-{template.endTime}
                </option>
              ))}
            </select>
          </label>
          <Field name="plannedLocalDate" label="Tarih" type="date" required />
          <Field name="startTime" label="Özel başlangıç" type="time" />
          <Field name="endTime" label="Özel bitiş" type="time" />
          <Field
            name="expectedBreakMinutes"
            label="Mola (dk)"
            type="number"
            defaultValue="0"
          />
          <Field
            name="lateToleranceMinutes"
            label="Geç toleransı"
            type="number"
            defaultValue="0"
          />
          <Field
            name="earlyDepartureToleranceMinutes"
            label="Erken çıkış toleransı"
            type="number"
            defaultValue="0"
          />
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input name="createSupportAssignment" type="checkbox" />
            Çalışan bu şubeye bağlı değilse, yalnız bu gün için destek ataması
            da oluştur.
          </label>
        </div>
      </div>
      <button
        className="mt-4 rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        disabled={pending}
        type="submit"
      >
        Vardiyaları oluştur
      </button>
    </form>
  );
}
function BranchSelect({
  branches,
  allowGlobal = false,
}: {
  branches: Branch[];
  allowGlobal?: boolean;
}) {
  return (
    <label>
      <span className="field-label">Şube</span>
      <select className="field-input" name="branchId" required={!allowGlobal}>
        {allowGlobal ? <option value="">Tüm organizasyon</option> : null}
        {branches.map((branch) => (
          <option key={branch.id} value={branch.id}>
            {branch.name}
          </option>
        ))}
      </select>
    </label>
  );
}
function Field({
  name,
  label,
  type = "text",
  required = false,
  defaultValue,
}: {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  defaultValue?: string;
}) {
  return (
    <label>
      <span className="field-label">{label}</span>
      <input
        className="field-input"
        defaultValue={defaultValue}
        min={type === "number" ? 0 : undefined}
        name={name}
        required={required}
        type={type}
      />
    </label>
  );
}
function dateRange(from: string, to: string) {
  const days: string[] = [];
  const current = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  while (current <= end) {
    days.push(current.toISOString().slice(0, 10));
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return days;
}
function formatDate(value: string) {
  return new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${value}T00:00:00Z`));
}
function dayLabel(value: string) {
  return new Intl.DateTimeFormat("tr-TR", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(`${value}T00:00:00Z`));
}
