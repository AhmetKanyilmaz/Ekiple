import type { InstallationManifestV1 } from "@workforce/contracts";
import Constants from "expo-constants";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { saveInstallationConfig } from "../../lib/installation-config";
import { BrandMark } from "../../ui/BrandMark";
import { PressableSurface } from "../../ui/PressableSurface";
import { colors, fonts } from "../../ui/tokens";
import {
  fetchConnectionManifest,
  parseConnectionQr,
  requiresLanAcknowledgement,
} from "./connection-qr";

export function ConnectionScreen({
  onConnected,
}: {
  onConnected: (manifest: InstallationManifestV1) => void;
}) {
  const [permission, requestPermission] = useCameraPermissions();
  const [showScanner, setShowScanner] = useState(false);
  const [serverUrl, setServerUrl] = useState("");
  const [candidate, setCandidate] = useState<InstallationManifestV1 | null>(
    null,
  );
  const [lanAcknowledged, setLanAcknowledged] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const clientVersion = Constants.expoConfig?.version ?? "1.0.0";

  async function loadServer(url: string) {
    setPending(true);
    setMessage(null);
    setCandidate(null);
    setLanAcknowledged(false);
    try {
      const manifest = await fetchConnectionManifest(url, fetch, clientVersion);
      setCandidate(manifest);
      setShowScanner(false);
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      setMessage(
        code === "INCOMPATIBLE_SERVER_VERSION"
          ? "Bu sunucu sürümü mobil uygulamayla uyumlu değil. Uygulamayı veya sunucuyu güncelleyin."
          : "Sunucu doğrulanamadı. Adresi kontrol edip tekrar deneyin.",
      );
    } finally {
      setPending(false);
    }
  }

  async function handleQr(value: string) {
    if (pending) return;
    setPending(true);
    setMessage(null);
    try {
      const qrManifest = parseConnectionQr(value, clientVersion);
      const verified = await fetchConnectionManifest(
        qrManifest.apiOrigin,
        fetch,
        clientVersion,
      );
      if (
        qrManifest.installationId !== verified.installationId ||
        qrManifest.installationName !== verified.installationName ||
        qrManifest.supabaseOrigin !== verified.supabaseOrigin ||
        qrManifest.publishableKey !== verified.publishableKey ||
        qrManifest.serverVersion !== verified.serverVersion
      ) {
        throw new Error("QR_MANIFEST_MISMATCH");
      }
      setCandidate(verified);
      setShowScanner(false);
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      setMessage(
        code === "INCOMPATIBLE_SERVER_VERSION"
          ? "Sunucu sürümü bu mobil uygulamayla uyumlu değil."
          : "Bu bir Ekiple kurulum bağlantı QR'ı değil veya sunucu doğrulanamadı.",
      );
    } finally {
      setPending(false);
    }
  }

  function confirmConnection() {
    if (
      !candidate ||
      (requiresLanAcknowledgement(candidate) && !lanAcknowledged)
    )
      return;
    const saved = saveInstallationConfig(candidate);
    onConnected(saved);
  }

  if (candidate) {
    const lan = requiresLanAcknowledgement(candidate);
    return (
      <ScrollView contentContainerStyle={styles.content}>
        <BrandMark />
        <Text style={styles.title}>Sunucu bağlantısını doğrulayın</Text>
        <Text style={styles.description}>
          Hesap bilgilerinizi girmeden önce doğru işletmeye bağlandığınızı
          kontrol edin.
        </Text>
        <View style={styles.card}>
          <Text style={styles.installationName}>
            {candidate.installationName}
          </Text>
          <Text style={styles.host}>{new URL(candidate.apiOrigin).host}</Text>
          <Text style={styles.protocol}>
            {lan ? "Yerel ağ · HTTP" : "Güvenli HTTPS"}
          </Text>
        </View>
        {lan ? (
          <View style={styles.warningCard}>
            <Text style={styles.warningText}>
              Bu bağlantı şifrelenmiyor. Yalnızca güvendiğiniz işletme Wi-Fi
              ağında devam edin.
            </Text>
            <PressableSurface
              accessibilityRole="checkbox"
              accessibilityState={{ checked: lanAcknowledged }}
              onPress={() => setLanAcknowledged((value) => !value)}
              style={styles.acknowledge}
            >
              <Text style={styles.acknowledgeText}>
                {lanAcknowledged ? "☑" : "☐"} Güvenilir yerel ağda olduğumu
                anlıyorum
              </Text>
            </PressableSurface>
          </View>
        ) : null}
        <PressableSurface
          accessibilityLabel="Bu sunucuya bağlan"
          disabled={lan && !lanAcknowledged}
          onPress={confirmConnection}
          style={[
            styles.primaryButton,
            lan && !lanAcknowledged && styles.disabled,
          ]}
        >
          <Text style={styles.primaryButtonText}>Bu sunucuya bağlan</Text>
        </PressableSurface>
        <PressableSurface
          accessibilityLabel="Başka sunucu seç"
          onPress={() => setCandidate(null)}
          style={styles.secondaryButton}
        >
          <Text style={styles.secondaryText}>Başka sunucu seç</Text>
        </PressableSurface>
      </ScrollView>
    );
  }

  if (showScanner) {
    return (
      <View style={styles.scannerScreen}>
        <View style={styles.scannerHeader}>
          <Text style={styles.title}>Kurulum QR kodunu okutun</Text>
          <PressableSurface
            accessibilityLabel="Geri"
            onPress={() => setShowScanner(false)}
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryText}>Geri</Text>
          </PressableSurface>
        </View>
        {!permission?.granted ? (
          <View style={styles.card}>
            <Text style={styles.description}>
              Bağlantı kodunu taramak için kamera izni gerekir.
            </Text>
            <PressableSurface
              accessibilityLabel="Kamera izni ver"
              onPress={requestPermission}
              style={styles.primaryButton}
            >
              <Text style={styles.primaryButtonText}>Kameraya izin ver</Text>
            </PressableSurface>
          </View>
        ) : (
          <CameraView
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={({ data }) => void handleQr(data)}
            style={styles.camera}
          />
        )}
        {message ? (
          <Text accessibilityLiveRegion="polite" style={styles.error}>
            {message}
          </Text>
        ) : null}
        {pending ? (
          <ActivityIndicator color={colors.accent} style={styles.spinner} />
        ) : null}
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={styles.screen}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <BrandMark />
        <Text style={styles.title}>Ekiple sunucunuza bağlanın</Text>
        <Text style={styles.description}>
          Devam etmek için işletmenizin yönetici panelindeki kurulum QR kodunu
          okutun veya sunucu adresini girin.
        </Text>
        <PressableSurface
          accessibilityLabel="Kurulum QR kodunu tara"
          onPress={() => setShowScanner(true)}
          style={styles.primaryButton}
        >
          <Text style={styles.primaryButtonText}>Kurulum QR kodunu tara</Text>
        </PressableSurface>
        <View style={styles.card}>
          <Text style={styles.label}>Sunucu adresi</Text>
          <TextInput
            accessibilityLabel="Sunucu adresi"
            autoCapitalize="none"
            autoCorrect={false}
            editable={!pending}
            keyboardType="url"
            onChangeText={setServerUrl}
            placeholder="https://ekip.isletmeniz.com"
            style={styles.input}
            value={serverUrl}
          />
          <PressableSurface
            accessibilityLabel="Sunucuyu doğrula"
            disabled={pending || !serverUrl.trim()}
            onPress={() => void loadServer(serverUrl)}
            style={[
              styles.primaryButton,
              (pending || !serverUrl.trim()) && styles.disabled,
            ]}
          >
            {pending ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text style={styles.primaryButtonText}>Sunucuyu doğrula</Text>
            )}
          </PressableSurface>
        </View>
        {message ? (
          <Text accessibilityLiveRegion="polite" style={styles.error}>
            {message}
          </Text>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.canvas, flex: 1 },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 24,
    paddingVertical: 36,
  },
  scannerScreen: {
    backgroundColor: colors.canvas,
    flex: 1,
    padding: 24,
    paddingTop: 56,
  },
  scannerHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  camera: { borderRadius: 24, flex: 1, marginTop: 24, overflow: "hidden" },
  title: {
    color: colors.ink,
    fontFamily: fonts.bold,
    fontSize: 28,
    lineHeight: 36,
    marginTop: 18,
  },
  description: {
    color: colors.muted,
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 23,
    marginTop: 10,
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: 16,
    borderWidth: 1,
    marginTop: 22,
    padding: 20,
  },
  label: {
    color: colors.ink,
    fontFamily: fonts.semibold,
    fontSize: 14,
    marginBottom: 8,
  },
  input: {
    borderColor: colors.line,
    borderRadius: 10,
    borderWidth: 1,
    color: colors.ink,
    fontFamily: fonts.regular,
    fontSize: 15,
    height: 48,
    paddingHorizontal: 12,
  },
  primaryButton: {
    alignItems: "center",
    backgroundColor: colors.brand,
    borderRadius: 12,
    justifyContent: "center",
    minHeight: 50,
    marginTop: 18,
    paddingHorizontal: 16,
  },
  primaryButtonText: { color: "#ffffff", fontFamily: fonts.bold, fontSize: 15 },
  secondaryButton: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 42,
    paddingHorizontal: 12,
  },
  secondaryText: {
    color: colors.accent,
    fontFamily: fonts.semibold,
    fontSize: 14,
  },
  installationName: { color: colors.ink, fontFamily: fonts.bold, fontSize: 20 },
  host: {
    color: colors.accent,
    fontFamily: fonts.medium,
    fontSize: 15,
    marginTop: 8,
  },
  protocol: {
    color: colors.muted,
    fontFamily: fonts.regular,
    fontSize: 13,
    marginTop: 4,
  },
  warningCard: {
    backgroundColor: colors.warningSoft,
    borderRadius: 14,
    marginTop: 16,
    padding: 16,
  },
  warningText: {
    color: colors.ink,
    fontFamily: fonts.medium,
    fontSize: 14,
    lineHeight: 21,
  },
  acknowledge: { marginTop: 12, paddingVertical: 8 },
  acknowledgeText: {
    color: colors.ink,
    fontFamily: fonts.semibold,
    fontSize: 14,
  },
  disabled: { opacity: 0.5 },
  error: {
    backgroundColor: colors.dangerSoft,
    borderRadius: 10,
    color: colors.danger,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 14,
    padding: 12,
  },
  spinner: { marginTop: 18 },
});
