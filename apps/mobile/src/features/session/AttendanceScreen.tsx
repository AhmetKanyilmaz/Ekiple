import type { AttendanceSession } from "@workforce/contracts";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Modal,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { apiRequest, MobileApiError } from "../../lib/api";
import { PressableSurface } from "../../ui/PressableSurface";
import { StatusBadge } from "../../ui/StatusBadge";
import { colors, fonts } from "../../ui/tokens";
import { getAttendancePresentation } from "./attendance-presentation";
import { palette, ui } from "./ui";

export function AttendanceScreen({ isActive }: { isActive: boolean }) {
  const [current, setCurrent] = useState<AttendanceSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scannerAction, setScannerAction] = useState<
    "check-in" | "check-out" | null
  >(null);
  const [scannedToken, setScannedToken] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null);
  const scanLocked = useRef(false);

  const refresh = useCallback(async () => {
    try {
      setCurrent(
        await apiRequest<AttendanceSession | null>(
          "/api/v1/attendance/current",
        ),
      );
      setError(null);
    } catch {
      setError("Çalışma durumu sunucudan alınamadı.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initialRefresh = setTimeout(() => void refresh(), 0);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });
    return () => {
      clearTimeout(initialRefresh);
      subscription.remove();
    };
  }, [refresh]);

  async function transition(path: string) {
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      const session = await apiRequest<AttendanceSession>(path, {
        method: "POST",
        body: JSON.stringify({ idempotencyKey: uuid() }),
      });
      setCurrent(session);
      setMessage(
        path.includes("break/start")
          ? "Molanız başlatıldı."
          : "Molanız sona erdi.",
      );
    } catch (caught) {
      setError(messageFor(caught));
    } finally {
      setPending(false);
    }
  }

  async function sendQr(token: string, confirmUnscheduled = false) {
    const action = scannerAction;
    if (!action) return;
    const key = idempotencyKey ?? uuid();
    setIdempotencyKey(key);
    setPending(true);
    setError(null);
    try {
      const session = await apiRequest<AttendanceSession>(
        `/api/v1/attendance/${action}`,
        {
          method: "POST",
          body: JSON.stringify({
            qrToken: token,
            idempotencyKey: key,
            ...(action === "check-in" ? { confirmUnscheduled } : {}),
          }),
        },
      );
      setCurrent(session);
      scanLocked.current = false;
      setScannerAction(null);
      setScannedToken(null);
      setIdempotencyKey(null);
      setMessage(
        action === "check-in"
          ? "Girişiniz kaydedildi."
          : "Çıkışınız kaydedildi.",
      );
    } catch (caught) {
      if (
        caught instanceof MobileApiError &&
        caught.code === "UNSCHEDULED_CONFIRMATION_REQUIRED"
      ) {
        setScannedToken(token);
      } else {
        setError(messageFor(caught));
        scanLocked.current = false;
        setScannerAction(null);
        setIdempotencyKey(null);
      }
    } finally {
      setPending(false);
    }
  }

  function scanOnce(token: string, confirmUnscheduled = false) {
    if (scanLocked.current) return;
    scanLocked.current = true;
    void sendQr(token, confirmUnscheduled);
  }

  if (loading)
    return (
      <View style={styles.center}>
        <ActivityIndicator color={palette.accent} />
        <Text style={ui.muted}>Durum yenileniyor…</Text>
      </View>
    );
  const stateLabel =
    current?.state === "ON_BREAK"
      ? "Moladasınız"
      : current?.state === "WORKING"
        ? "Çalışıyorsunuz"
        : "Henüz giriş yapmadınız";
  const presentationState = !current
    ? "NOT_CHECKED_IN"
    : current.state === "ON_BREAK"
      ? "ON_BREAK"
      : "WORKING";
  const presentation = getAttendancePresentation(presentationState, isActive);
  return (
    <View>
      <Text style={ui.eyebrow}>Bugün</Text>
      <Text style={ui.title}>Çalışma durumum</Text>
      {!isActive ? (
        <Text style={ui.error}>
          Çalışan kaydınız pasif. Geçmiş bilgilerinizi görebilir, yeni devam
          işlemi yapamazsınız.
        </Text>
      ) : null}
      {message ? (
        <Text accessibilityLiveRegion="polite" style={ui.success}>
          {message}
        </Text>
      ) : null}
      {error ? (
        <Text accessibilityLiveRegion="polite" style={ui.error}>
          {error}
        </Text>
      ) : null}
      <View style={styles.stateCard}>
        <View style={styles.stateHeader}>
          <Text style={styles.stateLabel}>{stateLabel}</Text>
          <StatusBadge
            tone={current?.state === "ON_BREAK" ? "warning" : "success"}
          >
            {current?.state === "ON_BREAK"
              ? "Molada"
              : current
                ? "Çalışıyor"
                : "Hazır"}
          </StatusBadge>
        </View>
        {current ? (
          <>
            <Text style={styles.branch}>{current.branchName}</Text>
            <Text style={styles.time}>
              {new Date(current.checkInAt).toLocaleTimeString("tr-TR", {
                hour: "2-digit",
                minute: "2-digit",
              })}{" "}
              giriş
            </Text>
            {current.isUnscheduled ? (
              <View style={styles.badgeRow}>
                <StatusBadge tone="warning">Plansız çalışma</StatusBadge>
              </View>
            ) : null}
            {current.shiftBranchMismatch ? (
              <View style={styles.badgeRow}>
                <StatusBadge tone="warning">
                  Vardiya şubesiyle farklı
                </StatusBadge>
              </View>
            ) : null}
          </>
        ) : (
          <Text style={ui.muted}>
            Girişte gösterilen canlı QR kodunu tarayın.
          </Text>
        )}
      </View>
      {!current ? (
        <Action
          label={presentation.primaryAction.label}
          disabled={presentation.primaryAction.disabled || pending}
          onPress={() => {
            setScannerAction("check-in");
            setMessage(null);
          }}
        />
      ) : current.state === "WORKING" ? (
        <>
          <Action
            label={presentation.primaryAction.label}
            disabled={presentation.primaryAction.disabled || pending}
            onPress={() => transition("/api/v1/attendance/break/start")}
            secondary
          />
          <Action
            label="QR ile çıkış yap"
            disabled={!isActive || pending}
            onPress={() => setScannerAction("check-out")}
          />
        </>
      ) : (
        <Action
          label={presentation.primaryAction.label}
          disabled={presentation.primaryAction.disabled || pending}
          onPress={() => transition("/api/v1/attendance/break/end")}
        />
      )}
      <ScannerModal
        action={scannerAction}
        pending={pending}
        scannedToken={scannedToken}
        onClose={() => {
          scanLocked.current = false;
          setScannerAction(null);
          setScannedToken(null);
          setIdempotencyKey(null);
        }}
        onConfirm={() => {
          scanLocked.current = false;
          if (scannedToken) scanOnce(scannedToken, true);
        }}
        onScan={(token) => scanOnce(token)}
      />
    </View>
  );
}

function ScannerModal({
  action,
  pending,
  scannedToken,
  onClose,
  onConfirm,
  onScan,
}: {
  action: "check-in" | "check-out" | null;
  pending: boolean;
  scannedToken: string | null;
  onClose: () => void;
  onConfirm: () => void;
  onScan: (token: string) => void;
}) {
  const [permission, requestPermission] = useCameraPermissions();
  const unscheduledNotice = getAttendancePresentation("NOT_CHECKED_IN", true, {
    unscheduledConfirmation: true,
  }).notice;
  return (
    <Modal
      accessibilityViewIsModal
      animationType="fade"
      onRequestClose={onClose}
      visible={Boolean(action)}
    >
      <View style={styles.scanner}>
        <Text style={styles.scannerTitle}>
          {action === "check-in"
            ? "Giriş QR kodunu okutun"
            : "Çıkış QR kodunu okutun"}
        </Text>
        {!permission?.granted ? (
          <View style={styles.permission}>
            <Text style={styles.permissionText}>
              QR kodunu okuyabilmek için kamera izni gereklidir.
            </Text>
            <Action label="Kamera izni ver" onPress={requestPermission} />
          </View>
        ) : scannedToken ? (
          <View style={styles.confirm}>
            <Text style={styles.confirmTitle}>
              Bugün eşleşen vardiya bulunamadı
            </Text>
            <Text style={styles.permissionText}>
              {unscheduledNotice} Yönetici panelinde inceleme için görünecek.
            </Text>
            <Action
              label="Plansız girişi onayla"
              disabled={pending}
              onPress={onConfirm}
            />
            <Action label="Vazgeç" onPress={onClose} secondary />
          </View>
        ) : (
          <CameraView
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={({ data }) => onScan(data)}
            style={styles.camera}
          />
        )}
        {pending ? (
          <ActivityIndicator
            color="#fff"
            size="large"
            style={styles.cameraLoading}
          />
        ) : null}
        <PressableSurface
          accessibilityLabel="Tarayıcıyı kapat"
          onPress={onClose}
          style={styles.close}
        >
          <Text style={styles.closeText}>Kapat</Text>
        </PressableSurface>
      </View>
    </Modal>
  );
}

function Action({
  label,
  onPress,
  disabled,
  secondary,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
}) {
  return (
    <PressableSurface
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={[
        secondary ? ui.secondaryButton : ui.primaryButton,
        disabled && ui.disabled,
      ]}
    >
      <Text style={secondary ? ui.secondaryButtonText : ui.primaryButtonText}>
        {label}
      </Text>
    </PressableSurface>
  );
}
function messageFor(error: unknown) {
  if (error instanceof MobileApiError && error.code === "NETWORK_ERROR")
    return "İnternet bağlantısı kurulamadı. İşlem kaydedilmedi; tekrar deneyin.";
  if (error instanceof MobileApiError && error.code === "QR_INVALID")
    return "QR kodu geçersiz veya süresi dolmuş. Güncel kodu okutun.";
  if (
    error instanceof MobileApiError &&
    error.code === "ATTENDANCE_INVALID_TRANSITION"
  )
    return "Bu işlem mevcut çalışma durumunda yapılamaz. Durumu yenileyip tekrar deneyin.";
  return "İşlem tamamlanamadı. Lütfen tekrar deneyin.";
}
function uuid() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    return (char === "x" ? random : (random & 0x3) | 0x8).toString(16);
  });
}

const styles = StyleSheet.create({
  center: { alignItems: "center", paddingVertical: 80 },
  stateCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 18,
    marginTop: 18,
    padding: 24,
  },
  stateHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
  },
  stateLabel: {
    color: colors.ink,
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: 24,
  },
  branch: {
    color: colors.accent,
    fontFamily: fonts.semibold,
    fontSize: 15,
    marginTop: 14,
  },
  time: {
    color: colors.muted,
    fontFamily: fonts.regular,
    fontSize: 13,
    marginTop: 4,
  },
  badgeRow: { marginTop: 12 },
  scanner: { backgroundColor: "#101e36", flex: 1, paddingTop: 64 },
  scannerTitle: {
    color: "#fff",
    fontSize: 21,
    fontWeight: "800",
    paddingHorizontal: 20,
    paddingBottom: 18,
  },
  camera: { flex: 1 },
  cameraLoading: { left: 0, position: "absolute", right: 0, top: "48%" },
  close: {
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 12,
    bottom: 28,
    left: 24,
    padding: 14,
    position: "absolute",
    right: 24,
  },
  closeText: { color: palette.text, fontFamily: fonts.bold },
  permission: {
    backgroundColor: "#fff",
    borderRadius: 20,
    margin: 20,
    padding: 22,
  },
  permissionText: {
    color: palette.muted,
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 23,
  },
  confirm: {
    backgroundColor: "#fff",
    borderRadius: 20,
    margin: 20,
    padding: 22,
  },
  confirmTitle: {
    color: colors.ink,
    fontFamily: fonts.bold,
    fontSize: 20,
    fontWeight: "800",
    marginBottom: 10,
  },
});
