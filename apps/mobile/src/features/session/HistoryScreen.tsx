import type { AttendanceSession } from "@workforce/contracts";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { apiRequest } from "../../lib/api";
import { EmptyState } from "../../ui/EmptyState";
import { StatusBadge } from "../../ui/StatusBadge";
import { toneForStatus } from "../../ui/status";
import { colors, fonts } from "../../ui/tokens";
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
      <Text style={ui.title}>Devam kayıtlarım</Text>
      <Text style={ui.description}>
        Gerçekleşen şube, giriş–çıkış ve mola bilgileri.
      </Text>
      {error ? <Text style={ui.error}>{error}</Text> : null}
      {loading ? (
        <ActivityIndicator color={palette.emerald} style={{ marginTop: 40 }} />
      ) : sessions.length ? (
        sessions.map((session) => (
          <View key={session.id} style={styles.timelineRow}>
            <View style={styles.timelineRail}>
              <View style={styles.timelineDot} />
              <View style={styles.timelineLine} />
            </View>
            <View style={styles.timelineContent}>
              <View style={styles.header}>
                <Text style={styles.branch}>{session.branchName}</Text>
                <StatusBadge tone={toneForStatus(session.state)}>
                  {session.state === "MISSING_CHECKOUT"
                    ? "Eksik çıkış"
                    : "Tamamlandı"}
                </StatusBadge>
              </View>
              <Text style={styles.date}>
                {new Date(session.checkInAt).toLocaleDateString("tr-TR", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </Text>
              <Text style={styles.time}>
                {clock(session.checkInAt)} – {clock(session.checkOutAt)}
              </Text>
              <Text style={ui.muted}>
                Mola: {Math.round(session.totalBreakSeconds / 60)} dk
                {session.isUnscheduled ? " · Plansız çalışma" : ""}
                {session.shiftBranchMismatch ? " · Şube uyumsuzluğu" : ""}
              </Text>
            </View>
          </View>
        ))
      ) : (
        <EmptyState
          description="İlk girişinizden sonra geçmişiniz burada görünür."
          title="Devam kaydı yok"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  timelineRow: { flexDirection: "row", gap: 12, paddingTop: 18 },
  timelineRail: { alignItems: "center", width: 12 },
  timelineDot: {
    backgroundColor: colors.signal,
    borderRadius: 5,
    height: 10,
    marginTop: 5,
    width: 10,
  },
  timelineLine: {
    backgroundColor: colors.line,
    flex: 1,
    marginTop: 5,
    width: 1,
  },
  timelineContent: {
    borderBottomColor: colors.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flex: 1,
    paddingBottom: 18,
  },
  header: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    justifyContent: "space-between",
  },
  branch: {
    color: colors.ink,
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: 16,
  },
  date: {
    color: colors.muted,
    fontFamily: fonts.regular,
    fontSize: 12,
    marginTop: 5,
  },
  time: {
    color: colors.ink,
    fontFamily: fonts.semibold,
    fontSize: 16,
    fontVariant: ["tabular-nums"],
    marginTop: 9,
  },
});
function clock(value: string | null) {
  return value
    ? new Date(value).toLocaleTimeString("tr-TR", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Europe/Istanbul",
      })
    : "—";
}
