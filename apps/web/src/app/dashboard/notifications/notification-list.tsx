"use client";

import type { Notification } from "@workforce/contracts";
import { useRouter } from "next/navigation";

import { PageHeader } from "@/components/ui/page-header";
import { resolveWebNotificationDestination } from "@/lib/notification/destination";

export function NotificationList({
  notifications,
}: {
  notifications: Notification[];
}) {
  const router = useRouter();
  async function openNotification(item: Notification) {
    const destination = resolveWebNotificationDestination(
      item.notificationType,
      item.payload,
    );
    try {
      await fetch(`/api/v1/notifications/${item.id}`, { method: "PATCH" });
    } finally {
      if (destination) router.push(destination);
      else router.refresh();
    }
  }
  return (
    <div className="space-y-6">
      <PageHeader
        description="Vardiya, devam ve talep durumlarındaki önemli değişiklikleri takip edin."
        title="Bildirimler"
      />
      <section
        aria-label="Bildirim listesi"
        className="surface-panel overflow-hidden"
      >
        {notifications.length ? (
          notifications.map((item) => (
            <button
              aria-label={`${item.title}, ${item.readAt ? "okundu" : "okunmadı"}`}
              className={`block w-full border-b border-line p-5 text-left motion-safe:transition-colors last:border-0 hover:bg-slate-50 ${item.readAt ? "bg-white" : "bg-accent/5"}`}
              key={item.id}
              onClick={() => void openNotification(item)}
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
                    aria-hidden="true"
                    className="mt-1 size-2 shrink-0 rounded-full bg-accent"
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
      </section>
    </div>
  );
}
