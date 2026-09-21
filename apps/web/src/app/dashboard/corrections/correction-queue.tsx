"use client";

import type {
  ApiFailure,
  ApiSuccess,
  CorrectionRequest,
} from "@workforce/contracts";
import { useRouter } from "next/navigation";
import { useState } from "react";

const requestTypeLabels = {
  TIME_CORRECTION: "Saat düzeltme",
  MISSING_CHECKOUT: "Eksik çıkış",
  ABSENCE_EXCUSE: "Mazeret bildirimi",
} as const;

const statusLabels = {
  PENDING: "Bekliyor",
  APPROVED: "Onaylandı",
  REJECTED: "Reddedildi",
} as const;

export function CorrectionQueue({
  requests,
}: {
  requests: CorrectionRequest[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [reviewComment, setReviewComment] = useState("");
  const [selfCorrectionReason, setSelfCorrectionReason] = useState("");

  async function review(id: string, decision: "APPROVED" | "REJECTED") {
    setPending(id);
    setMessage(null);
    const response = await fetch(`/api/v1/corrections/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        decision,
        reviewComment: reviewComment.trim() || null,
        selfCorrectionReason: selfCorrectionReason.trim() || null,
      }),
    });
    const result = (await response.json()) as ApiSuccess<unknown> | ApiFailure;
    setPending(null);
    if (!response.ok) {
      setMessage(
        "error" in result && result.error.code === "CONFLICT"
          ? "Talep uygulanamadı. Saatleri veya talebin güncel durumunu kontrol edin."
          : "İşlem tamamlanamadı. Şube yetkinizi ve kendi talebinizi incelemediğinizi kontrol edin.",
      );
      return;
    }
    setMessage(
      decision === "APPROVED"
        ? "Talep onaylandı ve kayıt güncellendi."
        : "Talep reddedildi.",
    );
    setReviewComment("");
    setSelfCorrectionReason("");
    router.refresh();
  }

  const pendingRequests = requests.filter((item) => item.status === "PENDING");
  const reviewedRequests = requests.filter((item) => item.status !== "PENDING");

  return (
    <div>
      <p className="text-sm font-semibold text-emerald-700">İNCELEME KUYRUĞU</p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">
        Düzeltme ve mazeret talepleri
      </h1>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
        Çalışan taleplerini geçmiş değerleri koruyan denetim kaydıyla onaylayın
        veya reddedin. Mazeret onayı sahte devam kaydı oluşturmaz.
      </p>
      {message ? (
        <p
          className="mt-4 rounded-xl border border-slate-200 bg-white p-3 text-sm"
          role="status"
        >
          {message}
        </p>
      ) : null}

      {pendingRequests.length ? (
        <section className="mt-6 grid gap-4">
          {pendingRequests.map((item) => (
            <article
              className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm"
              key={item.id}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold tracking-wide text-amber-700 uppercase">
                    {requestTypeLabels[item.requestType]}
                  </p>
                  <h2 className="mt-1 font-semibold">{item.employeeName}</h2>
                  <p className="mt-1 text-sm text-slate-500">
                    {item.branchName} ·{" "}
                    {new Date(item.createdAt).toLocaleString("tr-TR")}
                  </p>
                </div>
                <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                  Bekliyor
                </span>
              </div>
              <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-700">
                {item.reason}
              </p>
              {item.requestedCheckInAt || item.requestedCheckOutAt ? (
                <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-slate-500">İstenen giriş</dt>
                    <dd className="font-medium">
                      {formatTime(item.requestedCheckInAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">İstenen çıkış</dt>
                    <dd className="font-medium">
                      {formatTime(item.requestedCheckOutAt)}
                    </dd>
                  </div>
                </dl>
              ) : null}
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                <label>
                  <span className="field-label">İnceleme notu</span>
                  <input
                    className="field-input"
                    onChange={(event) => setReviewComment(event.target.value)}
                    placeholder="Çalışana gösterilecek not"
                    value={reviewComment}
                  />
                </label>
                <label>
                  <span className="field-label">
                    Kendi kaydınızsa zorunlu gerekçe
                  </span>
                  <input
                    className="field-input"
                    onChange={(event) =>
                      setSelfCorrectionReason(event.target.value)
                    }
                    placeholder="Owner self-correction denetim gerekçesi"
                    value={selfCorrectionReason}
                  />
                </label>
              </div>
              <div className="mt-4 flex gap-2">
                <button
                  className="rounded-xl bg-emerald-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                  disabled={pending === item.id}
                  onClick={() => review(item.id, "APPROVED")}
                  type="button"
                >
                  Onayla
                </button>
                <button
                  className="rounded-xl border border-red-200 px-4 py-2 text-sm font-semibold text-red-700 disabled:opacity-50"
                  disabled={pending === item.id}
                  onClick={() => review(item.id, "REJECTED")}
                  type="button"
                >
                  Reddet
                </button>
              </div>
            </article>
          ))}
        </section>
      ) : (
        <Empty
          title="Bekleyen talep yok"
          description="Yeni talepler geldiğinde burada görünecek."
        />
      )}

      <section className="mt-8">
        <h2 className="text-lg font-semibold">İncelenen talepler</h2>
        <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {reviewedRequests.length ? (
            reviewedRequests.map((item) => (
              <div
                className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 last:border-0"
                key={item.id}
              >
                <div>
                  <p className="font-medium">
                    {item.employeeName} · {requestTypeLabels[item.requestType]}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.branchName} ·{" "}
                    {item.reviewComment ?? "İnceleme notu yok"}
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${item.status === "APPROVED" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}
                >
                  {statusLabels[item.status]}
                </span>
              </div>
            ))
          ) : (
            <p className="p-5 text-sm text-slate-500">
              Henüz incelenmiş talep yok.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

function formatTime(value: string | null) {
  return value ? new Date(value).toLocaleString("tr-TR") : "Değişiklik yok";
}
function Empty({ title, description }: { title: string; description: string }) {
  return (
    <section className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
      <h2 className="font-semibold">{title}</h2>
      <p className="mt-2 text-sm text-slate-500">{description}</p>
    </section>
  );
}
