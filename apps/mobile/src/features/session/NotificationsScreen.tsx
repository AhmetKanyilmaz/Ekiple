import type { Notification } from "@workforce/contracts";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { apiRequest } from "../../lib/api";
import {
  enablePushNotifications,
  resolveNotificationDestination,
  type NotificationDestination,
  type PushOptInResult,
} from "../../lib/push-notifications";
import { EmptyState } from "../../ui/EmptyState";
import { PressableSurface } from "../../ui/PressableSurface";
import { colors } from "../../ui/tokens";
import { ui } from "./ui";

export function NotificationsScreen({
  onNavigate,
}: {
  onNavigate: (target: NotificationDestination) => void;
}) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pushResult, setPushResult] = useState<PushOptInResult | null>(null);
  const [enablingPush, setEnablingPush] = useState(false);
  useEffect(() => {
    apiRequest<Notification[]>("/api/v1/notifications")
      .then((data) => {
        setNotifications(data);
        setError(null);
      })
      .catch(() => setError("Bildirimler sunucudan alınamadı."));
  }, []);
  async function markRead(item: Notification) {
    if (item.readAt) return;
    try {
      await apiRequest(`/api/v1/notifications/${item.id}`, {
        method: "PATCH",
      });
      setNotifications((current) =>
        current.map((value) =>
          value.id === item.id
            ? { ...value, readAt: new Date().toISOString() }
            : value,
        ),
      );
      setError(null);
    } catch {
      setError("Bildirim güncellenemedi. Tekrar deneyin.");
    }
  }
  async function optInToPush() {
    setEnablingPush(true);
    setPushResult(await enablePushNotifications());
    setEnablingPush(false);
  }
  async function openNotification(item: Notification) {
    await markRead(item);
    onNavigate(resolveNotificationDestination(item.payload));
  }
  return (
    <View>
      <Text style={ui.title}>Güncellemeler</Text>
      <Text style={ui.description}>
        Vardiya, devam ve talep durumlarınızdaki değişiklikler.
      </Text>
      <PressableSurface
        accessibilityLabel="Duyuruları aç"
        onPress={() => onNavigate({ target: "announcements" })}
        style={ui.secondaryButton}
      >
        <Text style={ui.secondaryButtonText}>Duyuruları gör</Text>
      </PressableSurface>
      <View style={styles.pushCard}>
        <Text style={ui.cardTitle}>Telefon bildirimleri</Text>
        <Text style={ui.muted}>
          Uygulama kapalıyken de vardiya ve talep güncellemelerini almak için
          cihaz bildirimlerini açabilirsiniz. Uygulama içi bildirimler her zaman
          çalışmaya devam eder.
        </Text>
        <PressableSurface
          accessibilityLabel="Telefon bildirimlerini aç"
          disabled={enablingPush || pushResult === "enabled"}
          onPress={optInToPush}
          style={ui.secondaryButton}
        >
          <Text style={ui.secondaryButtonText}>
            {enablingPush
              ? "Bildirimler ayarlanıyor…"
              : pushResult === "enabled"
                ? "Telefon bildirimleri açık"
                : "Telefon bildirimlerini aç"}
          </Text>
        </PressableSurface>
        {pushResult && pushResult !== "enabled" ? (
          <Text style={ui.muted}>{pushResultMessage(pushResult)}</Text>
        ) : null}
      </View>
      {error ? <Text style={ui.error}>{error}</Text> : null}
      {notifications.length ? (
        notifications.map((item) => (
          <PressableSurface
            accessibilityLabel={`${item.title}, ${item.readAt ? "okundu" : "okunmadı"}`}
            key={item.id}
            onPress={() => openNotification(item)}
            style={[styles.notification, !item.readAt ? styles.unread : null]}
          >
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View
                style={{
                  backgroundColor: item.readAt ? colors.line : colors.accent,
                  borderRadius: 5,
                  height: 10,
                  marginTop: 5,
                  width: 10,
                }}
              />
              <View style={{ flex: 1 }}>
                <Text style={ui.cardTitle}>{item.title}</Text>
                <Text style={ui.muted}>{item.body}</Text>
                <Text style={[ui.muted, { fontSize: 11 }]}>
                  {new Date(item.createdAt).toLocaleString("tr-TR")}
                </Text>
              </View>
            </View>
          </PressableSurface>
        ))
      ) : (
        <EmptyState
          description="Önemli güncellemeler burada görünecek."
          title="Henüz bildirim yok"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pushCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 12,
    marginBottom: 12,
    padding: 16,
  },
  notification: {
    backgroundColor: colors.surface,
    borderBottomColor: colors.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 16,
  },
  unread: {
    backgroundColor: colors.successSoft,
    marginHorizontal: -8,
    paddingHorizontal: 8,
  },
});

function pushResultMessage(result: PushOptInResult) {
  if (result === "denied") {
    return "Bildirim izni verilmedi. Uygulama içindeki güncellemeleri yine görebilirsiniz.";
  }
  if (result === "unavailable") {
    return "Bu cihaz veya kurulum telefon bildirimi desteklemiyor. Uygulama içi bildirimler kullanılabilir.";
  }
  return "Bildirim ayarı kaydedilemedi. Bağlantınızı kontrol edip tekrar deneyin.";
}
