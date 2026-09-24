import type {
  AttendanceSession,
  CorrectionRequest,
  ShiftAssignment,
} from "@workforce/contracts";
import { useEffect, useState } from "react";
import { Text, TextInput, View } from "react-native";

import { apiRequest } from "../../lib/api";
import { PressableSurface } from "../../ui/PressableSurface";
import { StatusBadge } from "../../ui/StatusBadge";
import { toneForStatus } from "../../ui/status";
import { LeaveScreen } from "./LeaveScreen";
import { palette, ui } from "./ui";

type Kind = "MISSING_CHECKOUT" | "TIME_CORRECTION" | "ABSENCE_EXCUSE";

export function RequestsScreen({ isActive }: { isActive: boolean }) {
  const [section, setSection] = useState<"LEAVE" | "CORRECTION">("LEAVE");
  return (
    <View>
      <View accessibilityRole="tablist" style={[ui.row, { marginBottom: 18 }]}>
        {(["LEAVE", "CORRECTION"] as const).map((value) => (
          <PressableSurface
            accessibilityLabel={value === "LEAVE" ? "İzin" : "Düzeltme"}
            accessibilityRole="tab"
            accessibilityState={{ selected: section === value }}
            key={value}
            onPress={() => setSection(value)}
            style={{
              backgroundColor: section === value ? palette.green : "#fff",
              borderColor: palette.border,
              borderRadius: 12,
              borderWidth: 1,
              flex: 1,
              padding: 12,
            }}
          >
            <Text
              style={{
                color: section === value ? "#fff" : palette.text,
                fontSize: 13,
                fontWeight: "800",
                textAlign: "center",
              }}
            >
              {value === "LEAVE" ? "İzin" : "Düzeltme"}
            </Text>
          </PressableSurface>
        ))}
      </View>
      {section === "LEAVE" ? (
        <LeaveScreen isActive={isActive} />
      ) : (
        <CorrectionRequestsScreen isActive={isActive} />
      )}
    </View>
  );
}

function CorrectionRequestsScreen({ isActive }: { isActive: boolean }) {
  const [requests, setRequests] = useState<CorrectionRequest[]>([]);
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [shifts, setShifts] = useState<ShiftAssignment[]>([]);
  const [kind, setKind] = useState<Kind>("MISSING_CHECKOUT");
  const [target, setTarget] = useState<string | null>(null);
  const [requestedTime, setRequestedTime] = useState("");
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function load() {
    const from = new Date();
    const to = new Date();
    to.setDate(to.getDate() + 30);
    try {
      const [requestData, sessionData, shiftData] = await Promise.all([
        apiRequest<CorrectionRequest[]>("/api/v1/corrections"),
        apiRequest<AttendanceSession[]>("/api/v1/attendance/history"),
        apiRequest<ShiftAssignment[]>(
          `/api/v1/shifts?from=${iso(from)}&to=${iso(to)}`,
        ),
      ]);
      setRequests(requestData);
      setSessions(sessionData);
      setShifts(shiftData);
      setLoadError(null);
    } catch {
      setLoadError("Talep bilgileri sunucudan alınamadı. Tekrar deneyin.");
    }
  }
  useEffect(() => {
    const initialLoad = setTimeout(() => void load(), 0);
    return () => clearTimeout(initialLoad);
  }, []);
  const targets = kind === "ABSENCE_EXCUSE" ? shifts : sessions;

  async function submit() {
    if (!target || reason.trim().length < 3) return;
    setPending(true);
    setMessage(null);
    try {
      await apiRequest("/api/v1/corrections", {
        method: "POST",
        body: JSON.stringify({
          requestType: kind,
          attendanceSessionId: kind === "ABSENCE_EXCUSE" ? null : target,
          shiftAssignmentId: kind === "ABSENCE_EXCUSE" ? target : null,
          requestedCheckInAt:
            kind === "TIME_CORRECTION" && requestedTime
              ? new Date(requestedTime).toISOString()
              : null,
          requestedCheckOutAt:
            kind === "MISSING_CHECKOUT" && requestedTime
              ? new Date(requestedTime).toISOString()
              : null,
          reason: reason.trim(),
        }),
      });
      setMessage("Talebiniz yönetici incelemesine gönderildi.");
      setReason("");
      setRequestedTime("");
      setTarget(null);
      await load();
    } catch {
      setMessage(
        "Talep gönderilemedi. Tarih-saat biçimini ve seçiminizi kontrol edin.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <View>
      <Text style={ui.title}>Düzeltme ve mazeret</Text>
      <Text style={ui.description}>
        Eksik çıkış veya saat düzeltmesi isteyin; gelmediğiniz vardiya için
        hastalık/mazeret açıklaması gönderin.
      </Text>
      {!isActive ? (
        <Text style={ui.error}>
          Pasif çalışan hesabından yeni talep gönderilemez.
        </Text>
      ) : null}
      {message ? (
        <Text style={message.startsWith("Talebiniz") ? ui.success : ui.error}>
          {message}
        </Text>
      ) : null}
      {loadError ? <Text style={ui.error}>{loadError}</Text> : null}
      <View style={ui.card}>
        <Text style={ui.cardTitle}>Yeni talep</Text>
        <View style={[ui.row, { flexWrap: "wrap", marginTop: 12 }]}>
          {(
            ["MISSING_CHECKOUT", "TIME_CORRECTION", "ABSENCE_EXCUSE"] as Kind[]
          ).map((value) => (
            <PressableSurface
              accessibilityLabel={kindLabel(value)}
              accessibilityRole="radio"
              accessibilityState={{ selected: kind === value }}
              key={value}
              onPress={() => {
                setKind(value);
                setTarget(null);
              }}
              style={{
                backgroundColor: kind === value ? palette.green : "#f1f5f9",
                borderRadius: 10,
                padding: 10,
              }}
            >
              <Text
                style={{
                  color: kind === value ? "#fff" : palette.text,
                  fontSize: 12,
                  fontWeight: "700",
                }}
              >
                {kindLabel(value)}
              </Text>
            </PressableSurface>
          ))}
        </View>
        <Text style={ui.label}>
          {kind === "ABSENCE_EXCUSE" ? "Vardiya" : "Devam kaydı"}
        </Text>
        {targets.slice(0, 12).map((item) => (
          <PressableSurface
            accessibilityLabel={`${"branchName" in item ? item.branchName : "Vardiya"}, ${new Date("checkInAt" in item ? item.checkInAt : item.plannedStartAt).toLocaleDateString("tr-TR")}`}
            accessibilityRole="radio"
            accessibilityState={{ selected: target === item.id }}
            key={item.id}
            onPress={() => setTarget(item.id)}
            style={{
              borderColor:
                target === item.id ? palette.emerald : palette.border,
              borderRadius: 10,
              borderWidth: 1,
              marginBottom: 7,
              padding: 11,
            }}
          >
            <Text
              style={{ color: palette.text, fontSize: 13, fontWeight: "700" }}
            >
              {"branchName" in item ? item.branchName : "Vardiya"} ·{" "}
              {new Date(
                "checkInAt" in item ? item.checkInAt : item.plannedStartAt,
              ).toLocaleDateString("tr-TR")}
            </Text>
          </PressableSurface>
        ))}
        {kind !== "ABSENCE_EXCUSE" ? (
          <>
            <Text style={ui.label}>
              {kind === "MISSING_CHECKOUT"
                ? "Doğru çıkış zamanı"
                : "Doğru giriş zamanı"}
            </Text>
            <TextInput
              accessibilityLabel={
                kind === "MISSING_CHECKOUT"
                  ? "Doğru çıkış zamanı"
                  : "Doğru giriş zamanı"
              }
              autoCapitalize="none"
              onChangeText={setRequestedTime}
              placeholder="2026-09-22T18:00:00+03:00"
              style={ui.input}
              value={requestedTime}
            />
          </>
        ) : null}
        <Text style={ui.label}>Açıklama</Text>
        <TextInput
          accessibilityLabel="Açıklama"
          multiline
          onChangeText={setReason}
          placeholder={
            kind === "ABSENCE_EXCUSE"
              ? "Hastalık raporu / mazeret açıklaması"
              : "Kaydın neden düzeltilmesi gerektiği"
          }
          style={[ui.input, { minHeight: 90, paddingTop: 12 }]}
          value={reason}
        />
        <PressableSurface
          accessibilityLabel="Talebi gönder"
          disabled={!isActive || pending || !target || reason.trim().length < 3}
          onPress={submit}
          style={[
            ui.primaryButton,
            (!isActive || pending || !target || reason.trim().length < 3) &&
              ui.disabled,
          ]}
        >
          <Text style={ui.primaryButtonText}>Talebi gönder</Text>
        </PressableSurface>
      </View>
      <Text style={[ui.cardTitle, { marginTop: 24 }]}>Önceki talepler</Text>
      {requests.map((item) => (
        <View key={item.id} style={ui.card}>
          <Text style={ui.cardTitle}>{kindLabel(item.requestType)}</Text>
          <Text style={ui.muted}>{item.reason}</Text>
          <View style={{ marginTop: 10 }}>
            <StatusBadge tone={toneForStatus(item.status)}>
              {item.status === "APPROVED"
                ? "Onaylandı"
                : item.status === "REJECTED"
                  ? "Reddedildi"
                  : "İncelemede"}
            </StatusBadge>
          </View>
          {item.reviewComment ? (
            <Text style={ui.muted}>Yönetici notu: {item.reviewComment}</Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}
function iso(date: Date) {
  return date.toISOString().slice(0, 10);
}
function kindLabel(value: Kind) {
  return value === "MISSING_CHECKOUT"
    ? "Eksik çıkış"
    : value === "TIME_CORRECTION"
      ? "Saat düzeltme"
      : "Mazeret";
}
