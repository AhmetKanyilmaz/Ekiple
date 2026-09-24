import type { Notification } from "@workforce/contracts";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { apiRequest } from "../../lib/api";
import { EmptyState } from "../../ui/EmptyState";
import { PressableSurface } from "../../ui/PressableSurface";
import { colors } from "../../ui/tokens";
import { ui } from "./ui";

export function NotificationsScreen() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [error, setError] = useState<string | null>(null);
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
  return (
    <View>
      <Text style={ui.title}>Güncellemeler</Text>
      <Text style={ui.description}>
        Vardiya, devam ve talep durumlarınızdaki değişiklikler.
      </Text>
      {error ? <Text style={ui.error}>{error}</Text> : null}
      {notifications.length ? (
        notifications.map((item) => (
          <PressableSurface
            accessibilityLabel={`${item.title}, ${item.readAt ? "okundu" : "okunmadı"}`}
            key={item.id}
            onPress={() => markRead(item)}
            style={[styles.notification, !item.readAt ? styles.unread : null]}
          >
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View
                style={{
                  backgroundColor: item.readAt ? colors.line : colors.signal,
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
