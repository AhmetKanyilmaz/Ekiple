import type { Notification } from "@workforce/contracts";

import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";

import { NotificationList } from "./notification-list";

export default async function NotificationsPage() {
  const { supabase } = await loadAuthorizationRequest();
  const { data, error } = await supabase
    .from("notifications")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error("Bildirimler yüklenemedi");
  const notifications: Notification[] = data.map((item) => ({
    id: item.id,
    notificationType: item.notification_type,
    title: item.title,
    body: item.body,
    payload: item.payload as Record<string, unknown>,
    readAt: item.read_at,
    createdAt: item.created_at,
  }));
  return <NotificationList notifications={notifications} />;
}
