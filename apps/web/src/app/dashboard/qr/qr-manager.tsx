"use client";

import type {
  ApiFailure,
  ApiSuccess,
  Branch,
  QrEntryPoint,
} from "@workforce/contracts";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

export function QrManager({
  branches,
  entryPoints,
}: {
  branches: Branch[];
  entryPoints: QrEntryPoint[];
}) {
  const router = useRouter();
  const [showForm, setShowForm] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pairing, setPairing] = useState<{
    url: string;
    expiresAt: string;
  } | null>(null);

  async function createEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await mutate(
      "create",
      "/api/v1/qr/entry-points",
      "POST",
      { branchId: form.get("branchId"), name: form.get("name") },
      "Giriş noktası oluşturuldu.",
    );
    setShowForm(false);
  }
  async function createPairing(entry: QrEntryPoint) {
    const result = await mutate<{ url: string; expiresAt: string }>(
      entry.id,
      `/api/v1/qr/entry-points/${entry.id}/pairing-links`,
      "POST",
      undefined,
      "Tek kullanımlık bağlantı oluşturuldu.",
    );
    if (result) setPairing(result);
  }
  async function configure(entry: QrEntryPoint, rotateSecurity: boolean) {
    await mutate(
      entry.id,
      `/api/v1/qr/entry-points/${entry.id}`,
      "PATCH",
      {
        isActive: rotateSecurity ? entry.isActive : !entry.isActive,
        rotateSecurity,
      },
      rotateSecurity
        ? "QR güvenlik sürümü yenilendi; eski kodlar geçersiz."
        : entry.isActive
          ? "Giriş noktası pasife alındı."
          : "Giriş noktası aktifleştirildi.",
    );
  }
  async function revoke(deviceId: string) {
    await mutate(
      deviceId,
      `/api/v1/qr/devices/${deviceId}`,
      "DELETE",
      undefined,
      "Ekran bağlantısı iptal edildi.",
    );
  }
  async function mutate<T = unknown>(
    id: string,
    url: string,
    method: string,
    body: unknown,
    success: string,
  ): Promise<T | null> {
    setPending(id);
    setMessage(null);
    const response = await fetch(url, {
      method,
      headers: { "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const result = (await response.json()) as ApiSuccess<T> | ApiFailure;
    setPending(null);
    if (!response.ok) {
      setMessage(
        "İşlem tamamlanamadı. Şube yetkisini ve kayıt durumunu kontrol edin.",
      );
      return null;
    }
    setMessage(success);
    router.refresh();
    return "data" in result ? result.data : null;
  }
  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-emerald-700">
            GİRİŞ NOKTALARI
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">
            QR ekranları
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">
            Herhangi bir çevrim içi tarayıcı veya tableti tek kullanımlık
            bağlantıyla giriş ekranına dönüştürün.
          </p>
        </div>
        <button
          className="h-11 rounded-xl bg-[#12372a] px-5 text-sm font-semibold text-white"
          onClick={() => setShowForm((value) => !value)}
          type="button"
        >
          {showForm ? "Formu kapat" : "+ Giriş noktası"}
        </button>
      </div>
      {message ? (
        <p
          className="mt-4 rounded-xl border border-slate-200 bg-white p-3 text-sm"
          role="status"
        >
          {message}
        </p>
      ) : null}
      {pairing ? (
        <section className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <h2 className="font-semibold text-amber-950">
            Tek kullanımlık ekran bağlantısı
          </h2>
          <p className="mt-1 text-sm text-amber-900">
            10 dakika içinde ekran olacak cihazda açın. Bağlantı yalnız bir kez
            kullanılabilir.
          </p>
          <div className="mt-3 flex gap-2">
            <input
              className="field-input font-mono text-xs"
              readOnly
              value={pairing.url}
            />
            <button
              className="rounded-xl bg-amber-900 px-4 text-sm font-semibold text-white"
              onClick={() => navigator.clipboard.writeText(pairing.url)}
              type="button"
            >
              Kopyala
            </button>
          </div>
        </section>
      ) : null}
      {showForm ? (
        <form
          className="mt-5 rounded-2xl border border-emerald-200 bg-white p-5"
          onSubmit={createEntry}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              <span className="field-label">Şube</span>
              <select className="field-input" name="branchId" required>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="field-label">Giriş noktası adı</span>
              <input
                className="field-input"
                name="name"
                placeholder="Personel Girişi"
                required
              />
            </label>
          </div>
          <button
            className="mt-4 rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white"
            disabled={pending === "create"}
            type="submit"
          >
            Kaydet
          </button>
        </form>
      ) : null}
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {entryPoints.map((entry) => (
          <article
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            key={entry.id}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold">{entry.name}</h2>
                <p className="mt-1 text-sm text-slate-500">
                  {entry.branchName} · Güvenlik sürümü {entry.securityVersion}
                </p>
              </div>
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-semibold ${entry.isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}
              >
                {entry.isActive ? "Aktif" : "Pasif"}
              </span>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                className="action-button"
                disabled={!entry.isActive || pending === entry.id}
                onClick={() => createPairing(entry)}
                type="button"
              >
                Ekran bağla
              </button>
              <button
                className="action-button"
                onClick={() => configure(entry, true)}
                type="button"
              >
                QR güvenliğini yenile
              </button>
              <button
                className="action-button"
                onClick={() => configure(entry, false)}
                type="button"
              >
                {entry.isActive ? "Pasife al" : "Aktifleştir"}
              </button>
            </div>
            <div className="mt-5 border-t border-slate-100 pt-4">
              <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                Bağlı ekranlar
              </h3>
              {entry.devices.length === 0 ? (
                <p className="mt-2 text-sm text-slate-400">
                  Henüz ekran bağlı değil.
                </p>
              ) : (
                <div className="mt-2 space-y-2">
                  {entry.devices.map((device) => (
                    <div
                      className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 p-3 text-sm"
                      key={device.id}
                    >
                      <div>
                        <p className="font-medium">{device.name}</p>
                        <p className="text-xs text-slate-400">
                          {device.revokedAt
                            ? "İptal edildi"
                            : device.lastSeenAt
                              ? `Son bağlantı: ${new Date(device.lastSeenAt).toLocaleString("tr-TR")}`
                              : "Henüz bağlanmadı"}
                        </p>
                      </div>
                      {!device.revokedAt ? (
                        <button
                          className="text-xs font-semibold text-red-700"
                          onClick={() => revoke(device.id)}
                          type="button"
                        >
                          İptal et
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </article>
        ))}
      </div>
      {entryPoints.length === 0 ? (
        <section className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <h2 className="font-semibold">Henüz QR giriş noktası yok</h2>
          <p className="mt-2 text-sm text-slate-500">
            Önce şube için bir giriş noktası oluşturun.
          </p>
        </section>
      ) : null}
    </div>
  );
}
