"use client";

import type { ApiFailure, ApiSuccess, Branch } from "@workforce/contracts";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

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
    setMessage(null);
    setPendingId("create");
    const form = new FormData(event.currentTarget);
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

    event.currentTarget.reset();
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
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-emerald-700">
            PERSONEL YAPISI
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">
            Şubeler
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            İş yerlerini ve çalışanların görev yapabileceği konumları yönetin.
          </p>
        </div>
        {canManage ? (
          <button
            className="h-11 rounded-xl bg-[#12372a] px-5 text-sm font-semibold text-white transition hover:bg-[#1c513f]"
            onClick={() => setShowForm((value) => !value)}
            type="button"
          >
            {showForm ? "Formu kapat" : "+ Yeni şube"}
          </button>
        ) : null}
      </div>

      {message ? (
        <p
          className="mt-5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700"
          role="status"
        >
          {message}
        </p>
      ) : null}

      {showForm ? (
        <form
          className="mt-5 rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm"
          onSubmit={createBranch}
        >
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
        <section className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <h2 className="font-semibold">Henüz şube yok</h2>
          <p className="mt-2 text-sm text-slate-500">
            İlk çalışma konumunu ekleyerek personel yapısını kurmaya başlayın.
          </p>
        </section>
      ) : (
        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {branches.map((branch) => (
            <article
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              key={branch.id}
            >
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-semibold">{branch.name}</h2>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${branch.isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}
                >
                  {branch.isActive ? "Aktif" : "Pasif"}
                </span>
              </div>
              <p className="mt-3 min-h-10 text-sm leading-5 text-slate-600">
                {branch.address || "Adres belirtilmedi"}
              </p>
              {canManage ? (
                <button
                  className="mt-5 text-sm font-semibold text-slate-600 hover:text-slate-950 disabled:opacity-50"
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
            </article>
          ))}
        </div>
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
