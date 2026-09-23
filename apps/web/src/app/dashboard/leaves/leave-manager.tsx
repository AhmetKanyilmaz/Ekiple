"use client";

import type {
  ApiFailure,
  ApiSuccess,
  Employee,
  LeaveBalance,
  LeaveRequest,
  LeaveType,
} from "@workforce/contracts";
import { useRouter } from "next/navigation";
import { useState } from "react";

const leaveLabels: Record<LeaveType, string> = {
  ANNUAL: "Yıllık izin",
  SICK: "Hastalık izni",
  UNPAID: "Ücretsiz izin",
  EXCUSE: "Mazeret izni",
  OTHER: "Diğer",
};
const statusLabels = {
  PENDING: "Bekliyor",
  APPROVED: "Onaylandı",
  REJECTED: "Reddedildi",
  CANCELLED: "İptal edildi",
} as const;

export function LeaveManager({
  requests,
  balances,
  employees,
  isOwner,
}: {
  requests: LeaveRequest[];
  balances: LeaveBalance[];
  employees: Employee[];
  isOwner: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [reviewComment, setReviewComment] = useState("");
  const [selfReviewReason, setSelfReviewReason] = useState("");
  const [balanceEmployeeId, setBalanceEmployeeId] = useState("");
  const [balanceDays, setBalanceDays] = useState("");
  const [balanceReason, setBalanceReason] = useState("");
  const waiting = requests.filter((item) => item.status === "PENDING");
  const approved = requests.filter((item) => item.status === "APPROVED");

  async function review(id: string, decision: "APPROVED" | "REJECTED") {
    setPending(id);
    const response = await fetch(`/api/v1/leaves/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        action: "REVIEW",
        decision,
        reviewComment: reviewComment.trim() || null,
        selfReviewReason: selfReviewReason.trim() || null,
      }),
    });
    setPending(null);
    setMessage(
      response.ok
        ? decision === "APPROVED"
          ? "İzin onaylandı ve puantaja işlendi."
          : "İzin reddedildi."
        : "İşlem tamamlanamadı. Yetkiyi veya talebin güncel durumunu kontrol edin.",
    );
    if (response.ok) {
      setReviewComment("");
      setSelfReviewReason("");
      router.refresh();
    }
  }

  async function cancel(id: string) {
    const reason = window.prompt("İptal gerekçesi (en az 3 karakter)");
    if (!reason || reason.trim().length < 3) return;
    setPending(id);
    const response = await fetch(`/api/v1/leaves/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "CANCEL", reason: reason.trim() }),
    });
    setPending(null);
    setMessage(
      response.ok
        ? "İzin iptal edildi; yıllık izin kullanımı bakiyeye iade edildi."
        : "İzin iptal edilemedi.",
    );
    if (response.ok) router.refresh();
  }

  async function adjustBalance() {
    const amount = Number(balanceDays.replace(",", "."));
    if (!balanceEmployeeId || !amount || balanceReason.trim().length < 3)
      return;
    setPending("balance");
    const response = await fetch("/api/v1/leave-balances", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        employeeId: balanceEmployeeId,
        leaveType: "ANNUAL",
        amountDays: amount,
        reason: balanceReason.trim(),
      }),
    });
    setPending(null);
    setMessage(
      response.ok
        ? "Yıllık izin bakiyesi hareketi kaydedildi."
        : "Bakiye hareketi kaydedilemedi.",
    );
    if (response.ok) {
      setBalanceDays("");
      setBalanceReason("");
      router.refresh();
    }
  }

  async function uploadDocument(id: string, file: File) {
    const form = new FormData();
    form.set("file", file);
    setPending(`file:${id}`);
    const response = await fetch(`/api/v1/leaves/${id}/documents`, {
      method: "POST",
      body: form,
    });
    setPending(null);
    setMessage(
      response.ok
        ? "Belge güvenli olarak yüklendi."
        : "Belge yüklenemedi. PDF/JPEG/PNG ve en fazla 5 MB olmalı.",
    );
    if (response.ok) router.refresh();
  }

  async function openDocument(id: string) {
    const response = await fetch(`/api/v1/leave-documents/${id}`);
    const result = (await response.json()) as
      ApiSuccess<{ url: string }> | ApiFailure;
    if (response.ok && "data" in result) window.open(result.data.url, "_blank");
    else setMessage("Belge açılamadı veya erişim yetkiniz yok.");
  }

  return (
    <div>
      <p className="text-sm font-semibold text-emerald-700">İZİN YÖNETİMİ</p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">
        İzin talepleri ve bakiyeler
      </h1>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
        Yıllık, hastalık, ücretsiz ve mazeret izinlerini inceleyin. Onaylanan
        izinler aylık puantajda devamsızlıktan ayrı gösterilir.
      </p>
      {message ? (
        <p
          className="mt-4 rounded-xl border border-slate-200 bg-white p-3 text-sm"
          role="status"
        >
          {message}
        </p>
      ) : null}

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <Metric label="Bekleyen talep" value={waiting.length} />
        <Metric label="Onaylı izin" value={approved.length} />
        <Metric
          label="Toplam kalan yıllık izin"
          value={`${balances
            .filter((item) => item.leaveType === "ANNUAL")
            .reduce((sum, item) => sum + item.balanceDays, 0)} gün`}
        />
      </div>

      {isOwner ? (
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold">Yıllık izin bakiyesi ekle / düzelt</h2>
          <p className="mt-1 text-xs text-slate-500">
            Eksi değer düşer, artı değer ekler. Her değişiklik ayrı ve silinemez
            bir hareket olarak saklanır.
          </p>
          <div className="mt-4 grid gap-3 md:grid-cols-[2fr_1fr_2fr_auto]">
            <select
              className="field-input"
              onChange={(event) => setBalanceEmployeeId(event.target.value)}
              value={balanceEmployeeId}
            >
              <option value="">Çalışan seçin</option>
              {employees.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.fullName}
                </option>
              ))}
            </select>
            <input
              className="field-input"
              inputMode="decimal"
              onChange={(event) => setBalanceDays(event.target.value)}
              placeholder="Örn. 14 veya -1"
              value={balanceDays}
            />
            <input
              className="field-input"
              onChange={(event) => setBalanceReason(event.target.value)}
              placeholder="Açıklama"
              value={balanceReason}
            />
            <button
              className="rounded-xl bg-[#12372a] px-4 text-sm font-semibold text-white disabled:opacity-50"
              disabled={pending === "balance"}
              onClick={adjustBalance}
              type="button"
            >
              Kaydet
            </button>
          </div>
          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            {employees.map((employee) => {
              const balance =
                balances.find(
                  (item) =>
                    item.employeeId === employee.id &&
                    item.leaveType === "ANNUAL",
                )?.balanceDays ?? 0;
              return (
                <span
                  className="rounded-full bg-slate-100 px-3 py-1.5"
                  key={employee.id}
                >
                  {employee.fullName}: <strong>{balance} gün</strong>
                </span>
              );
            })}
          </div>
        </section>
      ) : null}

      <section className="mt-7 grid gap-4">
        <h2 className="text-lg font-semibold">Bekleyen talepler</h2>
        {waiting.length ? (
          waiting.map((item) => (
            <LeaveCard
              item={item}
              key={item.id}
              onCancel={cancel}
              onDocument={openDocument}
              onReview={review}
              onUpload={uploadDocument}
              pending={pending}
              reviewComment={reviewComment}
              selfReviewReason={selfReviewReason}
              setReviewComment={setReviewComment}
              setSelfReviewReason={setSelfReviewReason}
            />
          ))
        ) : (
          <Empty text="Bekleyen izin talebi yok." />
        )}
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-semibold">Geçmiş talepler</h2>
        <div className="mt-3 grid gap-3">
          {requests
            .filter((item) => item.status !== "PENDING")
            .map((item) => (
              <article
                className="rounded-2xl border border-slate-200 bg-white p-4"
                key={item.id}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium">
                      {item.employeeName} · {leaveLabels[item.leaveType]}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {dateRange(item)} · {item.branchName} ·{" "}
                      {item.durationDays} gün
                    </p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold">
                    {statusLabels[item.status]}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {item.documents.map((document) => (
                    <button
                      className="text-xs font-semibold text-emerald-800 underline"
                      key={document.id}
                      onClick={() => openDocument(document.id)}
                      type="button"
                    >
                      {document.fileName}
                    </button>
                  ))}
                  {item.status === "APPROVED" ? (
                    <button
                      className="ml-auto text-xs font-semibold text-red-700"
                      disabled={pending === item.id}
                      onClick={() => cancel(item.id)}
                      type="button"
                    >
                      İzni iptal et
                    </button>
                  ) : null}
                </div>
              </article>
            ))}
        </div>
      </section>
    </div>
  );
}

type LeaveCardProps = {
  item: LeaveRequest;
  pending: string | null;
  reviewComment: string;
  selfReviewReason: string;
  setReviewComment: (value: string) => void;
  setSelfReviewReason: (value: string) => void;
  onReview: (id: string, decision: "APPROVED" | "REJECTED") => void;
  onCancel: (id: string) => void;
  onUpload: (id: string, file: File) => void;
  onDocument: (id: string) => void;
};

function LeaveCard(props: LeaveCardProps) {
  const { item, pending } = props;
  return (
    <article className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-amber-700 uppercase">
            {leaveLabels[item.leaveType]}
          </p>
          <h3 className="mt-1 font-semibold">{item.employeeName}</h3>
          <p className="mt-1 text-sm text-slate-500">
            {dateRange(item)} · {item.durationDays} gün · {item.branchName}
          </p>
        </div>
        <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
          Bekliyor
        </span>
      </div>
      <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-700">
        {item.reason}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {item.documents.map((document) => (
          <button
            className="text-xs font-semibold text-emerald-800 underline"
            key={document.id}
            onClick={() => props.onDocument(document.id)}
            type="button"
          >
            {document.fileName}
          </button>
        ))}
        <label className="cursor-pointer rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold">
          Belge ekle
          <input
            accept="application/pdf,image/jpeg,image/png"
            className="hidden"
            disabled={pending === `file:${item.id}`}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) props.onUpload(item.id, file);
            }}
            type="file"
          />
        </label>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <label>
          <span className="field-label">İnceleme notu</span>
          <input
            className="field-input"
            onChange={(event) => props.setReviewComment(event.target.value)}
            placeholder="Çalışana gösterilecek not"
            value={props.reviewComment}
          />
        </label>
        <label>
          <span className="field-label">Kendi talebinizse zorunlu gerekçe</span>
          <input
            className="field-input"
            onChange={(event) => props.setSelfReviewReason(event.target.value)}
            placeholder="Denetim gerekçesi"
            value={props.selfReviewReason}
          />
        </label>
      </div>
      <div className="mt-4 flex gap-2">
        <button
          className="rounded-xl bg-emerald-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          disabled={pending === item.id}
          onClick={() => props.onReview(item.id, "APPROVED")}
          type="button"
        >
          Onayla
        </button>
        <button
          className="rounded-xl border border-red-200 px-4 py-2 text-sm font-semibold text-red-700 disabled:opacity-50"
          disabled={pending === item.id}
          onClick={() => props.onReview(item.id, "REJECTED")}
          type="button"
        >
          Reddet
        </button>
        <button
          className="ml-auto text-xs font-semibold text-slate-500"
          disabled={pending === item.id}
          onClick={() => props.onCancel(item.id)}
          type="button"
        >
          İptal et
        </button>
      </div>
    </article>
  );
}

function dateRange(item: LeaveRequest) {
  const portion =
    item.portion === "FULL_DAY"
      ? ""
      : item.portion === "FIRST_HALF"
        ? " · İlk yarı"
        : " · İkinci yarı";
  return `${item.startDate}${item.endDate === item.startDate ? "" : ` – ${item.endDate}`}${portion}`;
}
function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
    </div>
  );
}
function Empty({ text }: { text: string }) {
  return (
    <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
      {text}
    </p>
  );
}
