"use client";

import type { ApiFailure, ApiSuccess, Branch } from "@workforce/contracts";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";

export function BranchManager({
  branches,
  canManage,
}: {
  branches: Branch[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [showForm, setShowForm] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function createBranch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setMessage(null);
    setPendingId("create");
    const form = new FormData(formElement);
    const response = await fetch("/api/v1/branches", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: form.get("name"),
        address: form.get("address"),
        description: form.get("description"),
      }),
    });
    const body = (await response.json()) as ApiSuccess<Branch> | ApiFailure;
    setPendingId(null);

    if (!response.ok) {
      setMessage(
        "error" in body && body.error.code === "CONFLICT"
          ? "Bu ada sahip aktif bir şube zaten var."
          : "Şube kaydedilemedi. Alanları kontrol edip tekrar deneyin.",
      );
      return;
    }

    formElement.reset();
    setShowForm(false);
    setMessage("Şube başarıyla oluşturuldu.");
    router.refresh();
  }

  async function setActive(branch: Branch, isActive: boolean) {
    setMessage(null);
    setPendingId(branch.id);
    const response = await fetch(`/api/v1/branches/${branch.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ isActive }),
    });
    setPendingId(null);

    if (!response.ok) {
      setMessage("Şube durumu değiştirilemedi.");
      return;
    }

    setMessage(
      isActive ? "Şube yeniden aktifleştirildi." : "Şube pasife alındı.",
    );
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        action={
          canManage ? (
            <button
              className="primary-button"
              onClick={() => setShowForm((value) => !value)}
              type="button"
            >
              {showForm ? "Formu kapat" : "Yeni şube"}
            </button>
          ) : null
        }
        description="İş yerlerini ve çalışanların görev yapabileceği konumları yönetin."
        title="Şubeler"
      />

      {message ? (
        <p
          className="mt-5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700"
          role="status"
        >
          {message}
        </p>
      ) : null}

      {showForm ? (
        <form className="surface-panel p-5 sm:p-6" onSubmit={createBranch}>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Şube adı" name="name" required maxLength={120} />
            <Field label="Adres" name="address" maxLength={500} />
            <label className="md:col-span-2">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">
                Açıklama
              </span>
              <textarea
                className="min-h-24 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                maxLength={1000}
                name="description"
              />
            </label>
          </div>
          <button
            className="mt-4 h-10 rounded-xl bg-emerald-700 px-5 text-sm font-semibold text-white disabled:opacity-60"
            disabled={pendingId === "create"}
            type="submit"
          >
            {pendingId === "create" ? "Kaydediliyor…" : "Şubeyi kaydet"}
          </button>
        </form>
      ) : null}

      {branches.length === 0 ? (
        <section
          aria-label="Şube listesi"
          className="surface-panel border-dashed p-10 text-center"
        >
          <h2 className="font-semibold">Henüz şube yok</h2>
          <p className="mt-2 text-sm text-slate-500">
            İlk çalışma konumunu ekleyerek personel yapısını kurmaya başlayın.
          </p>
        </section>
      ) : (
        <section
          aria-label="Şube listesi"
          className="surface-panel divide-y divide-line"
        >
          {branches.map((branch) => (
            <article
              className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
              key={branch.id}
            >
              <div className="min-w-0">
                <h2 className="font-semibold">{branch.name}</h2>
                <p className="mt-1 text-sm text-slate-600">
                  {branch.address || "Adres belirtilmedi"}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <StatusBadge tone={branch.isActive ? "success" : "neutral"}>
                  {branch.isActive ? "Aktif" : "Pasif"}
                </StatusBadge>
                {canManage ? (
                  <button
                    className="action-button"
                    disabled={pendingId === branch.id}
                    onClick={() => setActive(branch, !branch.isActive)}
                    type="button"
                  >
                    {pendingId === branch.id
                      ? "İşleniyor…"
                      : branch.isActive
                        ? "Pasife al"
                        : "Yeniden aktifleştir"}
                  </button>
                ) : null}
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}

function Field({
  label,
  name,
  required = false,
  maxLength,
}: {
  label: string;
  name: string;
  required?: boolean;
  maxLength: number;
}) {
  return (
    <label>
      <span className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
      </span>
      <input
        className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-emerald-600"
        maxLength={maxLength}
        minLength={required ? 2 : undefined}
        name={name}
        required={required}
      />
    </label>
  );
}
