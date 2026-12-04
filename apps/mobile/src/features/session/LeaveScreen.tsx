import type {
  ApiFailure,
  ApiSuccess,
  LeaveBalance,
  LeavePortion,
  LeaveRequest,
  LeaveType,
} from "@workforce/contracts";
import * as DocumentPicker from "expo-document-picker";
import { fetch as expoFetch } from "expo/fetch";
import { File } from "expo-file-system";
import { useEffect, useState } from "react";
import { Text, TextInput, View } from "react-native";

import { apiRequest } from "../../lib/api";
import { getApiOrigin } from "../../lib/installation-config";
import { getSupabaseClient } from "../../lib/supabase";
import { PressableSurface } from "../../ui/PressableSurface";
import { StatusBadge } from "../../ui/StatusBadge";
import { toneForStatus } from "../../ui/status";
import { isLeaveSuccessMessage } from "./leave-presentation";
import { palette, ui } from "./ui";

const leaveLabels: Record<LeaveType, string> = {
  ANNUAL: "Yıllık",
  SICK: "Hastalık",
  UNPAID: "Ücretsiz",
  EXCUSE: "Mazeret",
  OTHER: "Diğer",
};
const statusLabels = {
  PENDING: "İncelemede",
  APPROVED: "Onaylandı",
  REJECTED: "Reddedildi",
  CANCELLED: "İptal edildi",
} as const;

export function LeaveScreen({ isActive }: { isActive: boolean }) {
  const today = new Date().toISOString().slice(0, 10);
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [balances, setBalances] = useState<LeaveBalance[]>([]);
  const [leaveType, setLeaveType] = useState<LeaveType>("ANNUAL");
  const [portion, setPortion] = useState<LeavePortion>("FULL_DAY");
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  async function load() {
    try {
      const [requestData, balanceData] = await Promise.all([
        apiRequest<LeaveRequest[]>("/api/v1/leaves"),
        apiRequest<LeaveBalance[]>("/api/v1/leave-balances"),
      ]);
      setRequests(requestData);
      setBalances(balanceData);
      setLoadError(null);
    } catch {
      setLoadError("İzin bilgileri sunucudan alınamadı. Tekrar deneyin.");
    }
  }

  useEffect(() => {
    const initialLoad = setTimeout(() => void load(), 0);
    return () => clearTimeout(initialLoad);
  }, []);

  async function submit() {
    if (reason.trim().length < 3) return;
    setPending("submit");
    setMessage(null);
    try {
      await apiRequest("/api/v1/leaves", {
        method: "POST",
        body: JSON.stringify({
          leaveType,
          startDate,
          endDate: portion === "FULL_DAY" ? endDate : startDate,
          portion,
          reason: reason.trim(),
        }),
      });
      setMessage("İzin talebiniz yönetici incelemesine gönderildi.");
      setReason("");
      await load();
    } catch {
      setMessage(
        "Talep gönderilemedi. Tarihleri, çakışan izinleri ve şube atamanızı kontrol edin.",
      );
    } finally {
      setPending(null);
    }
  }

  async function cancel(id: string) {
    setPending(id);
    setMessage(null);
    try {
      await apiRequest(`/api/v1/leaves/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          action: "CANCEL",
          reason: "Çalışan talebi geri çekti",
        }),
      });
      setMessage("İzin talebi iptal edildi.");
      await load();
    } catch {
      setMessage("İzin talebi iptal edilemedi. Tekrar deneyin.");
    } finally {
      setPending(null);
    }
  }

  async function attachDocument(id: string) {
    const selected = await DocumentPicker.getDocumentAsync({
      copyToCacheDirectory: true,
      multiple: false,
      type: ["application/pdf", "image/jpeg", "image/png"],
    });
    if (selected.canceled) return;
    const asset = selected.assets[0];
    if (!asset || (asset.size ?? 0) > 5 * 1024 * 1024) {
      setMessage("Belge en fazla 5 MB olabilir.");
      return;
    }
    let apiUrl = "";
    let accessToken: string | null = null;
    try {
      apiUrl = getApiOrigin();
      const { data } = await getSupabaseClient().auth.getSession();
      accessToken = data.session?.access_token ?? null;
    } catch {
      accessToken = null;
    }
    if (!accessToken) {
      setMessage("Oturum veya sunucu bağlantısı bulunamadı.");
      return;
    }
    setPending(`file:${id}`);
    try {
      const form = new FormData();
      form.append("file", new File(asset.uri), asset.name);
      const response = await expoFetch(
        `${apiUrl}/api/v1/leaves/${id}/documents`,
        {
          method: "POST",
          headers: { authorization: `Bearer ${accessToken}` },
          body: form,
        },
      );
      const result = (await response.json()) as
        ApiSuccess<unknown> | ApiFailure;
      if (!response.ok || !("data" in result)) throw new Error("upload failed");
      setMessage("Belge izin talebine eklendi.");
      await load();
    } catch {
      setMessage("Belge yüklenemedi. PDF/JPEG/PNG ve en fazla 5 MB olmalı.");
    } finally {
      setPending(null);
    }
  }

  const annualBalance =
    balances.find((item) => item.leaveType === "ANNUAL")?.balanceDays ?? 0;

  return (
    <View>
      <Text style={ui.title}>İzin ve rapor bildirimi</Text>
      <Text style={ui.description}>
        İzin tarihlerinizi gönderin; hastalık raporu veya destek belgesini
        talebe ekleyin. Kalan yıllık izniniz: {annualBalance} gün.
      </Text>
      {!isActive ? (
        <Text style={ui.error}>Pasif çalışan yeni izin talebi gönderemez.</Text>
      ) : null}
      {message ? (
        <Text style={isLeaveSuccessMessage(message) ? ui.success : ui.error}>
          {message}
        </Text>
      ) : null}
      {loadError ? <Text style={ui.error}>{loadError}</Text> : null}

      <View style={ui.card}>
        <Text style={ui.cardTitle}>Yeni izin talebi</Text>
        <Text style={ui.label}>İzin türü</Text>
        <View style={[ui.row, { flexWrap: "wrap" }]}>
          {(Object.keys(leaveLabels) as LeaveType[]).map((value) => (
            <Choice
              active={leaveType === value}
              key={value}
              label={leaveLabels[value]}
              onPress={() => setLeaveType(value)}
            />
          ))}
        </View>
        <Text style={ui.label}>Süre</Text>
        <View style={[ui.row, { flexWrap: "wrap" }]}>
          {(
            [
              ["FULL_DAY", "Tam gün"],
              ["FIRST_HALF", "İlk yarı"],
              ["SECOND_HALF", "İkinci yarı"],
            ] as [LeavePortion, string][]
          ).map(([value, label]) => (
            <Choice
              active={portion === value}
              key={value}
              label={label}
              onPress={() => setPortion(value)}
            />
          ))}
        </View>
        <Text style={ui.label}>Başlangıç tarihi</Text>
        <TextInput
          accessibilityLabel="Başlangıç tarihi"
          autoCapitalize="none"
          onChangeText={setStartDate}
          placeholder="2026-09-23"
          style={ui.input}
          value={startDate}
        />
        {portion === "FULL_DAY" ? (
          <>
            <Text style={ui.label}>Bitiş tarihi</Text>
            <TextInput
              accessibilityLabel="Bitiş tarihi"
              autoCapitalize="none"
              onChangeText={setEndDate}
              placeholder="2026-09-23"
              style={ui.input}
              value={endDate}
            />
          </>
        ) : null}
        <Text style={ui.label}>Açıklama</Text>
        <TextInput
          accessibilityLabel="Açıklama"
          multiline
          onChangeText={setReason}
          placeholder="İzin veya hastalık raporu açıklaması"
          style={[ui.input, { minHeight: 90, paddingTop: 12 }]}
          value={reason}
        />
        <PressableSurface
          accessibilityLabel="İzin talebini gönder"
          disabled={
            !isActive || pending === "submit" || reason.trim().length < 3
          }
          onPress={submit}
          style={[
            ui.primaryButton,
            (!isActive || pending === "submit" || reason.trim().length < 3) &&
              ui.disabled,
          ]}
        >
          <Text style={ui.primaryButtonText}>İzin talebini gönder</Text>
        </PressableSurface>
      </View>

      <Text style={[ui.cardTitle, { marginTop: 24 }]}>Önceki izinler</Text>
      {requests.map((item) => (
        <View key={item.id} style={ui.card}>
          <View style={[ui.row, { justifyContent: "space-between" }]}>
            <Text style={ui.cardTitle}>{leaveLabels[item.leaveType]}</Text>
            <StatusBadge tone={toneForStatus(item.status)}>
              {statusLabels[item.status]}
            </StatusBadge>
          </View>
          <Text style={ui.muted}>
            {item.startDate}
            {item.endDate === item.startDate ? "" : ` – ${item.endDate}`} ·{" "}
            {item.durationDays} gün · {item.branchName}
          </Text>
          <Text style={ui.muted}>{item.reason}</Text>
          {item.reviewComment ? (
            <Text style={ui.muted}>Yönetici notu: {item.reviewComment}</Text>
          ) : null}
          {item.documents.map((document) => (
            <Text key={document.id} style={ui.muted}>
              Belge: {document.fileName}
            </Text>
          ))}
          {item.status === "PENDING" || item.status === "APPROVED" ? (
            <View style={ui.row}>
              {item.status === "PENDING" ? (
                <PressableSurface
                  accessibilityLabel="Belge ekle"
                  disabled={pending === `file:${item.id}`}
                  onPress={() => attachDocument(item.id)}
                  style={[ui.secondaryButton, { flex: 1 }]}
                >
                  <Text style={ui.secondaryButtonText}>Belge ekle</Text>
                </PressableSurface>
              ) : null}
              <PressableSurface
                accessibilityLabel={
                  item.status === "APPROVED"
                    ? "Onaylanan izni iptal et"
                    : "İzin talebini geri çek"
                }
                disabled={pending === item.id}
                onPress={() => cancel(item.id)}
                style={[ui.secondaryButton, { flex: 1 }]}
              >
                <Text style={ui.dangerButtonText}>
                  {item.status === "APPROVED" ? "İzni iptal et" : "Geri çek"}
                </Text>
              </PressableSurface>
            </View>
          ) : null}
        </View>
      ))}
    </View>
  );
}

function Choice({
  active,
  label,
  onPress,
}: {
  active: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <PressableSurface
      accessibilityLabel={label}
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={{
        backgroundColor: active ? palette.primary : "#f1f5f9",
        borderRadius: 10,
        padding: 10,
      }}
    >
      <Text
        style={{
          color: active ? "#fff" : palette.text,
          fontSize: 12,
          fontWeight: "700",
        }}
      >
        {label}
      </Text>
    </PressableSurface>
  );
}
