"use client";

import type { Notification } from "@workforce/contracts";
import { useRouter } from "next/navigation";

export function NotificationList({
  notifications,
}: {
  notifications: Notification[];
}) {
  const router = useRouter();
  async function markRead(id: string) {
    await fetch(`/api/v1/notifications/${id}`, { method: "PATCH" });
    router.refresh();
  }
  return (
    <div>
      <p className="text-sm font-semibold text-emerald-700">HESAP AKIŞI</p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">
        Bildirimler
      </h1>
      <p className="mt-2 text-sm text-slate-600">
        Vardiya, devam ve talep durumlarındaki önemli değişiklikleri takip edin.
      </p>
      <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {notifications.length ? (
          notifications.map((item) => (
            <button
              className={`block w-full border-b border-slate-100 p-5 text-left last:border-0 ${item.readAt ? "bg-white" : "bg-emerald-50/50"}`}
              key={item.id}
              onClick={() => markRead(item.id)}
              type="button"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{item.title}</p>
                  <p className="mt-1 text-sm leading-6 text-slate-600">
                    {item.body}
                  </p>
                </div>
                {!item.readAt ? (
                  <span
                    className="mt-1 size-2 shrink-0 rounded-full bg-emerald-600"
                    aria-label="Okunmadı"
                  />
                ) : null}
              </div>
              <p className="mt-2 text-xs text-slate-400">
                {new Date(item.createdAt).toLocaleString("tr-TR")}
              </p>
            </button>
          ))
        ) : (
          <p className="p-8 text-center text-sm text-slate-500">
            Henüz bildiriminiz yok.
          </p>
        )}
      </div>
    </div>
  );
}
