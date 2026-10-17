"use client";

import type {
  Announcement,
  ApiFailure,
  ApiSuccess,
  CreateAnnouncementInput,
} from "@workforce/contracts";
import { Check, Clock3, Megaphone, Send, UsersRound, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useMemo, useState } from "react";

import { PageHeader } from "@/components/ui/page-header";

type BranchOption = { id: string; name: string };

export function AnnouncementManager({
  announcements,
  branches,
  role,
}: {
  announcements: Announcement[];
  branches: BranchOption[];
  role: "OWNER" | "MANAGER";
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [targetType, setTargetType] = useState<"ORGANIZATION" | "BRANCHES">(
    role === "OWNER" ? "ORGANIZATION" : "BRANCHES",
  );
  const [branchIds, setBranchIds] = useState<string[]>([]);
  const [expiresAt, setExpiresAt] = useState("");
  const [minimumExpiry] = useState(() =>
    new Date(Date.now() + 60_000).toISOString().slice(0, 16),
  );
  const [reviewing, setReviewing] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [withdrawId, setWithdrawId] = useState<string | null>(null);
  const [withdrawReason, setWithdrawReason] = useState("");

  const selectedBranches = useMemo(
    () => branches.filter((branch) => branchIds.includes(branch.id)),
    [branchIds, branches],
  );

  function toggleBranch(branchId: string) {
    setReviewing(false);
    setBranchIds((current) =>
      current.includes(branchId)
        ? current.filter((id) => id !== branchId)
        : [...current, branchId],
    );
  }

  function preparePublication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    if (targetType === "BRANCHES" && branchIds.length === 0) {
      setMessage("Duyuruyu görecek en az bir şube seçin.");
      return;
    }
    setReviewing(true);
  }

  async function publish() {
    setPending(true);
    setMessage(null);
    const input: CreateAnnouncementInput =
      targetType === "ORGANIZATION"
        ? {
            title,
            body,
            targetType,
            branchIds: [],
            expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
          }
        : {
            title,
            body,
            targetType,
            branchIds,
            expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
          };
    try {
      const response = await fetch("/api/v1/announcements", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
      });
      const result = (await response.json()) as
        ApiSuccess<{ id: string }> | ApiFailure;
      if (!response.ok) {
        setMessage(
          "error" in result && result.error.code === "FORBIDDEN"
            ? "Seçtiğiniz şubelerden biri için yayın yetkiniz yok."
            : "Duyuru yayınlanamadı. Alanları kontrol edip tekrar deneyin.",
        );
        return;
      }
      setTitle("");
      setBody("");
      setBranchIds([]);
      setExpiresAt("");
      setReviewing(false);
      setMessage("Duyuru yayınlandı ve alıcıları sabitlendi.");
      router.refresh();
    } catch {
      setMessage(
        "Sunucuyla bağlantı kurulamadı. Taslağınız korundu; tekrar deneyin.",
      );
    } finally {
      setPending(false);
    }
  }

  async function withdraw(announcementId: string) {
    setPending(true);
    setMessage(null);
    try {
      const response = await fetch(
        `/api/v1/announcements/${announcementId}/withdraw`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ reason: withdrawReason }),
        },
      );
      if (!response.ok) {
        setMessage("Duyuru geri çekilemedi. Gerekçe en az 10 karakter olmalı.");
        return;
      }
      setWithdrawId(null);
      setWithdrawReason("");
      setMessage("Duyuru geri çekildi; geçmiş kaydı korunuyor.");
      router.refresh();
    } catch {
      setMessage(
        "Sunucuyla bağlantı kurulamadı. Gerekçeniz korundu; tekrar deneyin.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-7">
      <PageHeader
        description="Şirket veya şube bilgisini bir kez yayınlayın; alıcıları ve okunma durumunu sonradan da izleyin."
        title="Duyurular"
      />

      {message ? (
        <p
          className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-100"
          role="status"
        >
          {message}
        </p>
      ) : null}

      <form
        className="surface-panel overflow-hidden"
        onSubmit={preparePublication}
      >
        <div className="grid lg:grid-cols-[minmax(0,1.45fr)_minmax(18rem,0.75fr)]">
          <div className="space-y-5 p-5 sm:p-7">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-blue-600 text-white shadow-sm shadow-blue-900/20">
                <Megaphone aria-hidden="true" size={20} />
              </span>
              <div>
                <h2 className="font-semibold text-ink">Yeni duyuru</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Yayınlandıktan sonra metin ve hedef değiştirilemez.
                </p>
              </div>
            </div>

            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                Duyuru başlığı
              </span>
              <input
                className="h-11 w-full rounded-xl border border-slate-300 bg-transparent px-3 text-sm text-ink outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700"
                maxLength={160}
                minLength={2}
                onChange={(event) => {
                  setTitle(event.target.value);
                  setReviewing(false);
                }}
                required
                value={title}
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                Duyuru metni
              </span>
              <textarea
                className="min-h-36 w-full resize-y rounded-xl border border-slate-300 bg-transparent px-3 py-3 text-sm leading-6 text-ink outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700"
                maxLength={5000}
                minLength={2}
                onChange={(event) => {
                  setBody(event.target.value);
                  setReviewing(false);
                }}
                required
                value={body}
              />
              <span className="mt-1 block text-right text-xs text-slate-400">
                {body.length} / 5000
              </span>
            </label>
            <label className="block max-w-sm">
              <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                Gösterim bitişi (isteğe bağlı)
              </span>
              <input
                className="h-11 w-full rounded-xl border border-slate-300 bg-transparent px-3 text-sm text-ink outline-none focus:border-blue-600 dark:border-slate-700"
                min={minimumExpiry}
                onChange={(event) => {
                  setExpiresAt(event.target.value);
                  setReviewing(false);
                }}
                type="datetime-local"
                value={expiresAt}
              />
            </label>
          </div>

          <aside className="border-t border-line bg-slate-50/80 p-5 sm:p-7 lg:border-t-0 lg:border-l dark:bg-slate-950/30">
            <div className="flex items-center gap-2 text-sm font-semibold text-ink">
              <UsersRound aria-hidden="true" size={18} /> Kim görecek?
            </div>
            {role === "OWNER" ? (
              <div className="mt-4 grid gap-2">
                <AudienceRadio
                  checked={targetType === "ORGANIZATION"}
                  label="Tüm organizasyon"
                  onChange={() => {
                    setTargetType("ORGANIZATION");
                    setReviewing(false);
                  }}
                />
                <AudienceRadio
                  checked={targetType === "BRANCHES"}
                  label="Seçili şubeler"
                  onChange={() => {
                    setTargetType("BRANCHES");
                    setReviewing(false);
                  }}
                />
              </div>
            ) : (
              <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
                Yalnızca yetkili olduğunuz şubeler listelenir.
              </p>
            )}

            {targetType === "BRANCHES" ? (
              <fieldset className="mt-5 space-y-2">
                <legend className="mb-2 text-xs font-semibold text-slate-500">
                  Hedef şubeler
                </legend>
                {branches.map((branch) => (
                  <label
                    className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                    key={branch.id}
                  >
                    <input
                      checked={branchIds.includes(branch.id)}
                      className="size-4 accent-blue-600"
                      onChange={() => toggleBranch(branch.id)}
                      type="checkbox"
                    />
                    {branch.name}
                  </label>
                ))}
                {branches.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    Yayınlayabileceğiniz aktif şube yok.
                  </p>
                ) : null}
              </fieldset>
            ) : (
              <div className="mt-5 rounded-xl border border-cyan-200 bg-cyan-50 p-4 text-sm text-cyan-950 dark:border-cyan-900 dark:bg-cyan-950/30 dark:text-cyan-100">
                <Check aria-hidden="true" className="mb-2" size={18} />
                <strong className="block">Tüm aktif çalışanlar</strong>
                <span className="mt-1 block leading-5 opacity-80">
                  Alıcı listesi yayın anında sabitlenir.
                </span>
              </div>
            )}
          </aside>
        </div>

        <div className="border-t border-line px-5 py-4 sm:px-7">
          {reviewing ? (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm text-slate-600 dark:text-slate-300">
                <strong className="text-ink">Yayın özeti:</strong>{" "}
                {targetType === "ORGANIZATION"
                  ? "Tüm aktif çalışanlar"
                  : selectedBranches.map((branch) => branch.name).join(", ")}
              </div>
              <div className="flex gap-2">
                <button
                  className="action-button"
                  onClick={() => setReviewing(false)}
                  type="button"
                >
                  Düzenle
                </button>
                <button
                  className="primary-button inline-flex items-center gap-2"
                  disabled={pending}
                  onClick={publish}
                  type="button"
                >
                  <Send aria-hidden="true" size={17} />
                  {pending ? "Yayınlanıyor…" : "Şimdi yayınla"}
                </button>
              </div>
            </div>
          ) : (
            <button className="primary-button" disabled={pending} type="submit">
              Yayını gözden geçir
            </button>
          )}
        </div>
      </form>

      <section aria-label="Duyuru geçmişi" className="space-y-3">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-ink">Yayın defteri</h2>
            <p className="mt-1 text-sm text-slate-500">
              Hedef ve alıcı geçmişi sonradan değişmez.
            </p>
          </div>
          <span className="text-sm tabular-nums text-slate-500">
            {announcements.length} kayıt
          </span>
        </div>
        {announcements.length === 0 ? (
          <div className="surface-panel border-dashed p-8 text-center text-sm text-slate-500">
            İlk duyuruyu yukarıdaki formdan yayınlayın.
          </div>
        ) : (
          announcements.map((announcement) => (
            <AnnouncementRow
              announcement={announcement}
              branches={branches}
              canWithdraw={role === "OWNER"}
              key={announcement.id}
              onCancelWithdraw={() => {
                setWithdrawId(null);
                setWithdrawReason("");
              }}
              onStartWithdraw={() => setWithdrawId(announcement.id)}
              onWithdraw={() => withdraw(announcement.id)}
              pending={pending}
              reason={withdrawReason}
              setReason={setWithdrawReason}
              withdrawing={withdrawId === announcement.id}
            />
          ))
        )}
      </section>
    </div>
  );
}

function AudienceRadio({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: () => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900">
      <input
        aria-label={label}
        checked={checked}
        className="size-4 accent-blue-600"
        name="audience"
        onChange={onChange}
        type="radio"
      />
      {label}
    </label>
  );
}

function AnnouncementRow({
  announcement,
  branches,
  canWithdraw,
  withdrawing,
  reason,
  setReason,
  onStartWithdraw,
  onCancelWithdraw,
  onWithdraw,
  pending,
}: {
  announcement: Announcement;
  branches: BranchOption[];
  canWithdraw: boolean;
  withdrawing: boolean;
  reason: string;
  setReason: (value: string) => void;
  onStartWithdraw: () => void;
  onCancelWithdraw: () => void;
  onWithdraw: () => void;
  pending: boolean;
}) {
  const targetNames = announcement.branchIds
    .map((id) => branches.find((branch) => branch.id === id)?.name)
    .filter(Boolean);
  const status = {
    CURRENT: {
      label: "Yayında",
      className:
        "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200",
    },
    EXPIRED: {
      label: "Süresi doldu",
      className:
        "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200",
    },
    WITHDRAWN: {
      label: "Geri çekildi",
      className:
        "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
    },
  }[announcement.status];

  return (
    <article className="surface-panel p-5 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status.className}`}
            >
              {status.label}
            </span>
            <span className="text-xs text-slate-500">
              {new Date(announcement.publishedAt).toLocaleString("tr-TR")}
            </span>
          </div>
          <h3 className="mt-3 text-base font-semibold text-ink">
            {announcement.title}
          </h3>
          <p className="mt-2 max-w-3xl whitespace-pre-wrap text-sm leading-6 text-slate-600 dark:text-slate-300">
            {announcement.body}
          </p>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <UsersRound aria-hidden="true" size={15} />
              {announcement.targetType === "ORGANIZATION"
                ? "Tüm organizasyon"
                : targetNames.join(", ") ||
                  `${announcement.branchIds.length} şube`}
            </span>
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Check aria-hidden="true" size={15} />
              {announcement.readCount ?? 0} / {announcement.recipientCount ?? 0}{" "}
              okundu
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock3 aria-hidden="true" size={15} />
              {announcement.expiresAt
                ? `${new Date(announcement.expiresAt).toLocaleString("tr-TR")} tarihinde sona erer`
                : "Süresiz"}
            </span>
          </div>
        </div>
        {canWithdraw && announcement.status === "CURRENT" && !withdrawing ? (
          <button
            className="action-button shrink-0"
            onClick={onStartWithdraw}
            type="button"
          >
            Geri çek
          </button>
        ) : null}
      </div>

      {announcement.status === "WITHDRAWN" && announcement.withdrawalReason ? (
        <p className="mt-4 border-l-2 border-slate-300 pl-3 text-sm text-slate-500">
          {announcement.withdrawalReason}
        </p>
      ) : null}
      {withdrawing ? (
        <div className="mt-5 border-t border-line pt-4">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
              Geri çekme gerekçesi
            </span>
            <textarea
              className="min-h-24 w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 text-sm text-ink outline-none focus:border-blue-600 dark:border-slate-700"
              maxLength={1000}
              minLength={10}
              onChange={(event) => setReason(event.target.value)}
              value={reason}
            />
          </label>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              className="primary-button inline-flex items-center gap-2"
              disabled={pending || reason.trim().length < 10}
              onClick={onWithdraw}
              type="button"
            >
              <X aria-hidden="true" size={16} /> Geri çekmeyi onayla
            </button>
            <button
              className="action-button"
              onClick={onCancelWithdraw}
              type="button"
            >
              Vazgeç
            </button>
          </div>
        </div>
      ) : null}
    </article>
  );
}
