import type { ShiftAssignment } from "@workforce/contracts";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { apiRequest } from "../../lib/api";
import { EmptyState } from "../../ui/EmptyState";
import { StatusBadge } from "../../ui/StatusBadge";
import { colors, fonts } from "../../ui/tokens";
import { palette, ui } from "./ui";

export function ShiftsScreen() {
  const [shifts, setShifts] = useState<ShiftAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const from = iso(new Date());
    const toDate = new Date();
    toDate.setDate(toDate.getDate() + 30);
    apiRequest<ShiftAssignment[]>(
      `/api/v1/shifts?from=${from}&to=${iso(toDate)}`,
    )
      .then((data) => {
        setShifts(data);
        setError(null);
      })
      .catch(() => setError("Vardiyalar sunucudan alınamadı."))
      .finally(() => setLoading(false));
  }, []);
  return (
    <View>
      <Text style={ui.title}>Yaklaşan vardiyalar</Text>
      <Text style={ui.description}>Önümüzdeki 30 günlük çalışma planınız.</Text>
      {error ? <Text style={ui.error}>{error}</Text> : null}
      {loading ? (
        <ActivityIndicator color={palette.emerald} style={{ marginTop: 40 }} />
      ) : shifts.length ? (
        shifts.map((shift) => (
          <View key={shift.id} style={styles.shift}>
            <View style={styles.shiftHeader}>
              <Text style={styles.date}>
                {new Date(shift.plannedStartAt).toLocaleDateString("tr-TR", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })}
              </Text>
              <StatusBadge
                tone={shift.status === "CANCELLED" ? "danger" : "success"}
              >
                {shift.status === "CANCELLED" ? "İptal" : "Planlandı"}
              </StatusBadge>
            </View>
            <Text style={styles.branch}>{shift.branchName}</Text>
            <Text style={styles.time}>
              {clock(shift.plannedStartAt)} – {clock(shift.plannedEndAt)}
            </Text>
            <Text style={ui.muted}>
              {shift.plan.expectedBreakMinutes} dk planlanan mola
            </Text>
          </View>
        ))
      ) : (
        <EmptyState
          description="Yeni bir vardiya atandığında burada ve bildirimlerde görünecek."
          title="Planlanmış vardiya yok"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  shift: {
    borderBottomColor: colors.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 18,
  },
  shiftHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    justifyContent: "space-between",
  },
  date: {
    color: colors.muted,
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: 12,
    textTransform: "capitalize",
  },
  branch: {
    color: colors.ink,
    fontFamily: fonts.semibold,
    fontSize: 16,
    marginTop: 12,
  },
  time: {
    color: colors.ink,
    fontFamily: fonts.bold,
    fontSize: 19,
    fontVariant: ["tabular-nums"],
    marginTop: 5,
  },
});
function iso(date: Date) {
  return date.toISOString().slice(0, 10);
}
function clock(value: string) {
  return new Date(value).toLocaleTimeString("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Istanbul",
  });
}
