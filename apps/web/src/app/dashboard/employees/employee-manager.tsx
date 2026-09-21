"use client";

import type {
  ApiFailure,
  ApiSuccess,
  Branch,
  Employee,
  ManagerBranchAssignment,
} from "@workforce/contracts";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";

type Action = "support" | "transfer" | "manager" | null;

export function EmployeeManager({
  employees,
  branches,
  isOwner,
}: {
  employees: Employee[];
  branches: Branch[];
  isOwner: boolean;
}) {
  const router = useRouter();
  const [showCreate, setShowCreate] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [action, setAction] = useState<{
    employeeId: string;
    type: Action;
  } | null>(null);
  const [managerAssignments, setManagerAssignments] = useState<
    ManagerBranchAssignment[]
  >([]);

  useEffect(() => {
    void fetch("/api/v1/manager-assignments")
      .then((response) => (response.ok ? response.json() : null))
      .then((body: ApiSuccess<ManagerBranchAssignment[]> | null) => {
        if (body) setManagerAssignments(body.data);
      });
  }, [employees]);

  async function createEmployee(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await mutate(
      "create",
      "/api/v1/employees",
      "POST",
      {
        fullName: form.get("fullName"),
        employeeNumber: form.get("employeeNumber"),
        email: form.get("email"),
        phone: form.get("phone"),
        jobTitle: form.get("jobTitle"),
        employmentStartDate: form.get("employmentStartDate"),
        primaryBranchId: form.get("primaryBranchId"),
      },
      "Çalışan profili oluşturuldu.",
    );
    event.currentTarget.reset();
    setShowCreate(false);
  }

  async function invite(employee: Employee, role: "EMPLOYEE" | "MANAGER") {
    await mutate(
      employee.id,
      `/api/v1/employees/${employee.id}/invite`,
      "POST",
      { role },
      role === "MANAGER"
        ? "Yönetici daveti gönderildi."
        : "Çalışan daveti gönderildi.",
    );
  }

  async function toggleActive(employee: Employee) {
    await mutate(
      employee.id,
      `/api/v1/employees/${employee.id}`,
      "PATCH",
      { isActive: employee.status !== "ACTIVE" },
      employee.status === "ACTIVE"
        ? "Çalışan pasife alındı."
        : "Çalışan aktifleştirildi.",
    );
  }

  async function submitAssignment(
    event: FormEvent<HTMLFormElement>,
    employee: Employee,
    type: Exclude<Action, null>,
  ) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const branchId = form.get("branchId");
    const startDate = form.get("startDate");
    const endDate = form.get("endDate") || null;
    if (type === "support") {
      await mutate(
        employee.id,
        `/api/v1/employees/${employee.id}/assignments`,
        "POST",
        { branchId, type: "SUPPORT", startDate, endDate },
        "Geçici destek ataması eklendi.",
      );
    } else if (type === "transfer") {
      await mutate(
        employee.id,
        `/api/v1/employees/${employee.id}/transfer`,
        "POST",
        { branchId, startDate },
        "Kalıcı şube transferi planlandı.",
      );
    } else {
      await mutate(
        employee.id,
        "/api/v1/manager-assignments",
        "POST",
        { managerEmployeeId: employee.id, branchId, startDate, endDate },
        "Yönetici şube yetkisi eklendi.",
      );
    }
    setAction(null);
  }

  async function endManagerAssignment(assignment: ManagerBranchAssignment) {
    const today = new Date().toISOString().slice(0, 10);
    await mutate(
      assignment.id,
      `/api/v1/manager-assignments/${assignment.id}`,
      "PATCH",
      { endDate: today },
      "Yönetici şube yetkisi bugün itibarıyla sonlandırıldı.",
    );
  }

  async function mutate(
    id: string,
    url: string,
    method: string,
    body: unknown,
    success: string,
  ) {
    setPending(id);
    setMessage(null);
    const response = await fetch(url, {
      method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const result = (await response.json()) as ApiFailure | ApiSuccess<unknown>;
    setPending(null);
    if (!response.ok) {
      const code = "error" in result ? result.error.code : "INTERNAL_ERROR";
      setMessage(
        code === "CONFLICT"
          ? "Bu kayıt mevcut bir dönem veya personel numarasıyla çakışıyor."
          : code === "FORBIDDEN"
            ? "Bu işlem için şube yetkiniz bulunmuyor."
            : "İşlem tamamlanamadı. Bilgileri ve tarihleri kontrol edin.",
      );
      return;
    }
    setMessage(success);
    router.refresh();
  }

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-emerald-700">
            PERSONEL YAPISI
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">
            Çalışanlar
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Profilleri, hesap davetlerini ve tarihçeli şube atamalarını yönetin.
          </p>
        </div>
        <button
          className="h-11 rounded-xl bg-[#12372a] px-5 text-sm font-semibold text-white"
          disabled={branches.length === 0}
          onClick={() => setShowCreate((value) => !value)}
          type="button"
        >
          {showCreate ? "Formu kapat" : "+ Yeni çalışan"}
        </button>
      </div>

      {branches.length === 0 ? (
        <p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Çalışan eklemeden önce aktif bir şube oluşturun.
        </p>
      ) : null}
      {message ? (
        <p
          className="mt-5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700"
          role="status"
        >
          {message}
        </p>
      ) : null}

      {showCreate ? (
        <EmployeeForm
          branches={branches}
          onSubmit={createEmployee}
          pending={pending === "create"}
        />
      ) : null}

      {employees.length === 0 ? (
        <section className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <h2 className="font-semibold">Henüz çalışan yok</h2>
          <p className="mt-2 text-sm text-slate-500">
            İlk çalışan profilini oluşturarak başlayın.
          </p>
        </section>
      ) : (
        <div className="mt-6 space-y-4">
          {employees.map((employee) => {
            const managerRows = managerAssignments.filter(
              (item) => item.managerEmployeeId === employee.id,
            );
            return (
              <article
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                key={employee.id}
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold">
                        {employee.fullName}
                      </h2>
                      <Badge active={employee.status === "ACTIVE"}>
                        {employee.status === "ACTIVE" ? "Aktif" : "Pasif"}
                      </Badge>
                      <Badge active={employee.membership?.status === "ACTIVE"}>
                        {accountLabel(employee)}
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm text-slate-500">
                      {employee.employeeNumber} ·{" "}
                      {employee.jobTitle || "Pozisyon belirtilmedi"}
                    </p>
                    {employee.email ? (
                      <p className="mt-2 text-sm text-slate-600">
                        {employee.email}
                        {employee.phone ? ` · ${employee.phone}` : ""}
                      </p>
                    ) : (
                      <p className="mt-2 text-sm text-slate-400">
                        İletişim bilgileri yalnız primary şube yöneticisine
                        açıktır.
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {!employee.membership && employee.email ? (
                      <button
                        className="action-button"
                        disabled={pending === employee.id}
                        onClick={() => invite(employee, "EMPLOYEE")}
                        type="button"
                      >
                        Çalışan daveti
                      </button>
                    ) : null}
                    {!employee.membership && employee.email && isOwner ? (
                      <button
                        className="action-button"
                        disabled={pending === employee.id}
                        onClick={() => invite(employee, "MANAGER")}
                        type="button"
                      >
                        Yönetici daveti
                      </button>
                    ) : null}
                    <button
                      className="action-button"
                      disabled={pending === employee.id}
                      onClick={() =>
                        setAction({ employeeId: employee.id, type: "support" })
                      }
                      type="button"
                    >
                      Destek ata
                    </button>
                    <button
                      className="action-button"
                      disabled={pending === employee.id}
                      onClick={() =>
                        setAction({ employeeId: employee.id, type: "transfer" })
                      }
                      type="button"
                    >
                      Şube değiştir
                    </button>
                    {isOwner &&
                    employee.membership?.role === "MANAGER" &&
                    employee.membership.status === "ACTIVE" ? (
                      <button
                        className="action-button"
                        onClick={() =>
                          setAction({
                            employeeId: employee.id,
                            type: "manager",
                          })
                        }
                        type="button"
                      >
                        Şube yetkisi ver
                      </button>
                    ) : null}
                    {isOwner ? (
                      <button
                        className="action-button"
                        disabled={pending === employee.id}
                        onClick={() => toggleActive(employee)}
                        type="button"
                      >
                        {employee.status === "ACTIVE"
                          ? "Pasife al"
                          : "Aktifleştir"}
                      </button>
                    ) : null}
                  </div>
                </div>

                {action?.employeeId === employee.id && action.type ? (
                  <AssignmentForm
                    branches={branches}
                    employee={employee}
                    onCancel={() => setAction(null)}
                    onSubmit={(event) =>
                      submitAssignment(event, employee, action.type!)
                    }
                    showEndDate={action.type !== "transfer"}
                    title={actionTitle(action.type)}
                  />
                ) : null}

                <div className="mt-5 border-t border-slate-100 pt-4">
                  <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    Şube geçmişi
                  </h3>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {employee.assignments.map((assignment) => (
                      <span
                        className="rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-700"
                        key={assignment.id}
                      >
                        {assignment.type === "PRIMARY" ? "Ana" : "Destek"}:{" "}
                        {assignment.branchName} ·{" "}
                        {formatDate(assignment.startDate)}–
                        {assignment.endDate
                          ? formatDate(assignment.endDate)
                          : "devam ediyor"}
                      </span>
                    ))}
                  </div>
                  {managerRows.length > 0 ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {managerRows.map((assignment) => (
                        <span
                          className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900"
                          key={assignment.id}
                        >
                          Yönetici: {assignment.branchName} ·{" "}
                          {formatDate(assignment.startDate)}–
                          {assignment.endDate
                            ? formatDate(assignment.endDate)
                            : "devam ediyor"}
                          {isOwner && !assignment.endDate ? (
                            <button
                              className="ml-2 font-semibold underline"
                              onClick={() => endManagerAssignment(assignment)}
                              type="button"
                            >
                              Bitir
                            </button>
                          ) : null}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function EmployeeForm({
  branches,
  onSubmit,
  pending,
}: {
  branches: Branch[];
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  pending: boolean;
}) {
  return (
    <form
      className="mt-5 rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm"
      onSubmit={onSubmit}
    >
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Field label="Ad soyad" name="fullName" required />
        <Field label="Personel numarası" name="employeeNumber" required />
        <Field label="E-posta" name="email" required type="email" />
        <Field label="Telefon" name="phone" />
        <Field label="Pozisyon" name="jobTitle" />
        <Field
          label="İşe başlangıç"
          name="employmentStartDate"
          required
          type="date"
        />
        <SelectBranch branches={branches} name="primaryBranchId" />
      </div>
      <button
        className="mt-5 h-10 rounded-xl bg-emerald-700 px-5 text-sm font-semibold text-white disabled:opacity-50"
        disabled={pending}
        type="submit"
      >
        {pending ? "Kaydediliyor…" : "Çalışanı kaydet"}
      </button>
    </form>
  );
}

function AssignmentForm({
  branches,
  employee,
  title,
  showEndDate,
  onSubmit,
  onCancel,
}: {
  branches: Branch[];
  employee: Employee;
  title: string;
  showEndDate: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onCancel: () => void;
}) {
  return (
    <form className="mt-5 rounded-xl bg-emerald-50 p-4" onSubmit={onSubmit}>
      <h3 className="font-semibold">
        {title}: {employee.fullName}
      </h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <SelectBranch branches={branches} />
        <Field label="Başlangıç" name="startDate" required type="date" />
        {showEndDate ? (
          <Field label="Bitiş (isteğe bağlı)" name="endDate" type="date" />
        ) : null}
      </div>
      <div className="mt-3 flex gap-2">
        <button
          className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white"
          type="submit"
        >
          Kaydet
        </button>
        <button
          className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-600"
          onClick={onCancel}
          type="button"
        >
          Vazgeç
        </button>
      </div>
    </form>
  );
}

function SelectBranch({
  branches,
  name = "branchId",
}: {
  branches: Branch[];
  name?: string;
}) {
  return (
    <label>
      <span className="mb-1.5 block text-sm font-medium text-slate-700">
        Şube
      </span>
      <select
        className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
        name={name}
        required
      >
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
  label,
  name,
  required = false,
  type = "text",
}: {
  label: string;
  name: string;
  required?: boolean;
  type?: string;
}) {
  return (
    <label>
      <span className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
      </span>
      <input
        className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
        name={name}
        required={required}
        type={type}
      />
    </label>
  );
}
function Badge({
  active,
  children,
}: {
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}
    >
      {children}
    </span>
  );
}
function accountLabel(employee: Employee) {
  if (!employee.membership) return "Davet edilmedi";
  if (employee.membership.status === "INVITED") return "Davet bekliyor";
  return employee.membership.role === "MANAGER"
    ? "Yönetici hesabı"
    : "Çalışan hesabı";
}
function actionTitle(action: Exclude<Action, null>) {
  return action === "support"
    ? "Geçici destek ataması"
    : action === "transfer"
      ? "Kalıcı şube değişikliği"
      : "Yönetici şube yetkisi";
}
function formatDate(value: string) {
  return new Intl.DateTimeFormat("tr-TR").format(new Date(`${value}T00:00:00`));
}
