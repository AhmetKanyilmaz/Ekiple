import type { Notification } from "@workforce/contracts";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { apiRequest } from "../../lib/api";
import { palette, ui } from "./ui";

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
      <Text style={ui.eyebrow}>BİLDİRİMLER</Text>
      <Text style={ui.title}>Güncellemeler</Text>
      <Text style={ui.description}>
        Vardiya, devam ve talep durumlarınızdaki değişiklikler.
      </Text>
      {error ? <Text style={ui.error}>{error}</Text> : null}
      {notifications.length ? (
        notifications.map((item) => (
          <Pressable
            key={item.id}
            onPress={() => markRead(item)}
            style={[
              ui.card,
              !item.readAt && {
                borderColor: "#6ee7b7",
                backgroundColor: "#ecfdf5",
              },
            ]}
          >
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View
                style={{
                  backgroundColor: item.readAt ? "#cbd5e1" : palette.emerald,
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
          </Pressable>
        ))
      ) : (
        <View style={ui.card}>
          <Text style={ui.cardTitle}>Henüz bildirim yok</Text>
          <Text style={ui.muted}>Önemli güncellemeler burada görünecek.</Text>
        </View>
      )}
    </View>
  );
}
