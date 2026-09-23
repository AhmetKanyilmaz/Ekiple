import type { ShiftAssignment } from "@workforce/contracts";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";

import { apiRequest } from "../../lib/api";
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
      <Text style={ui.eyebrow}>PLANIM</Text>
      <Text style={ui.title}>Yaklaşan vardiyalar</Text>
      <Text style={ui.description}>Önümüzdeki 30 günlük çalışma planınız.</Text>
      {error ? <Text style={ui.error}>{error}</Text> : null}
      {loading ? (
        <ActivityIndicator color={palette.emerald} style={{ marginTop: 40 }} />
      ) : shifts.length ? (
        shifts.map((shift) => (
          <View key={shift.id} style={ui.card}>
            <Text style={ui.cardTitle}>{shift.branchName}</Text>
            <Text style={ui.muted}>
              {new Date(shift.plannedStartAt).toLocaleDateString("tr-TR", {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
            </Text>
            <Text
              style={{
                color: palette.text,
                fontSize: 18,
                fontWeight: "800",
                marginTop: 10,
              }}
            >
              {clock(shift.plannedStartAt)} – {clock(shift.plannedEndAt)}
            </Text>
            <Text style={ui.muted}>
              {shift.plan.expectedBreakMinutes} dk planlanan mola
              {shift.status === "CANCELLED" ? " · İptal edildi" : ""}
            </Text>
          </View>
        ))
      ) : (
        <View style={ui.card}>
          <Text style={ui.cardTitle}>Planlanmış vardiya yok</Text>
          <Text style={ui.muted}>
            Yeni bir vardiya atandığında burada ve bildirimlerde görünecek.
          </Text>
        </View>
      )}
    </View>
  );
}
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
