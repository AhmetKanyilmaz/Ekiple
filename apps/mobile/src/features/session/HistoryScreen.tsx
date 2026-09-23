import type { AttendanceSession } from "@workforce/contracts";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";

import { apiRequest } from "../../lib/api";
import { palette, ui } from "./ui";

export function HistoryScreen() {
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    apiRequest<AttendanceSession[]>("/api/v1/attendance/history")
      .then((data) => {
        setSessions(data);
        setError(null);
      })
      .catch(() => setError("Devam geçmişi sunucudan alınamadı."))
      .finally(() => setLoading(false));
  }, []);
  return (
    <View>
      <Text style={ui.eyebrow}>GEÇMİŞ</Text>
      <Text style={ui.title}>Devam kayıtlarım</Text>
      <Text style={ui.description}>
        Gerçekleşen şube, giriş–çıkış ve mola bilgileri.
      </Text>
      {error ? <Text style={ui.error}>{error}</Text> : null}
      {loading ? (
        <ActivityIndicator color={palette.emerald} style={{ marginTop: 40 }} />
      ) : sessions.length ? (
        sessions.map((session) => (
          <View key={session.id} style={ui.card}>
            <View
              style={{ flexDirection: "row", justifyContent: "space-between" }}
            >
              <Text style={ui.cardTitle}>{session.branchName}</Text>
              <Text
                style={{
                  color:
                    session.state === "MISSING_CHECKOUT"
                      ? palette.red
                      : palette.emerald,
                  fontSize: 12,
                  fontWeight: "800",
                }}
              >
                {session.state === "MISSING_CHECKOUT"
                  ? "Eksik çıkış"
                  : "Tamamlandı"}
              </Text>
            </View>
            <Text style={ui.muted}>
              {new Date(session.checkInAt).toLocaleDateString("tr-TR", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </Text>
            <Text
              style={{
                color: palette.text,
                fontSize: 16,
                fontWeight: "700",
                marginTop: 9,
              }}
            >
              {clock(session.checkInAt)} – {clock(session.checkOutAt)}
            </Text>
            <Text style={ui.muted}>
              Mola: {Math.round(session.totalBreakSeconds / 60)} dk
              {session.isUnscheduled ? " · Plansız çalışma" : ""}
              {session.shiftBranchMismatch ? " · Şube uyumsuzluğu" : ""}
            </Text>
          </View>
        ))
      ) : (
        <View style={ui.card}>
          <Text style={ui.cardTitle}>Devam kaydı yok</Text>
          <Text style={ui.muted}>
            İlk girişinizden sonra geçmişiniz burada görünür.
          </Text>
        </View>
      )}
    </View>
  );
}
function clock(value: string | null) {
  return value
    ? new Date(value).toLocaleTimeString("tr-TR", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Europe/Istanbul",
      })
    : "—";
}
