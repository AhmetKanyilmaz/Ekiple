import {
  completeEmployeeActivationSchema,
  completedEmployeeActivationSchema,
  employeeActivationQrPayloadSchema,
  type ApiFailure,
  type ApiSuccess,
} from "@workforce/contracts";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { getApiOrigin } from "../../lib/installation-config";
import { getSupabaseClient } from "../../lib/supabase";
import { BrandMark } from "../../ui/BrandMark";
import { PressableSurface } from "../../ui/PressableSurface";
import { PasswordInput } from "../../ui/PasswordInput";
import { colors, fonts } from "../../ui/tokens";

export function ActivationScreen({ onCancel }: { onCancel: () => void }) {
  const [permission, requestPermission] = useCameraPermissions();
  const [token, setToken] = useState<string | null>(null);
  const [scanning, setScanning] = useState(true);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  function scan(value: string) {
    if (!scanning) return;
    setScanning(false);

    try {
      const result = employeeActivationQrPayloadSchema.safeParse(
        JSON.parse(value),
      );
      if (!result.success) throw new Error("invalid payload");
      setToken(result.data.token);
      setMessage(null);
    } catch {
      setMessage("Bu kod çalışan aktivasyon QR'ı değil.");
      setTimeout(() => setScanning(true), 1_200);
    }
  }

  async function activate() {
    if (!token) return;
    if (password !== confirmation) {
      setMessage("Şifreler birbiriyle eşleşmiyor.");
      return;
    }

    const input = completeEmployeeActivationSchema.safeParse({
      token,
      password,
    });
    if (!input.success) {
      setMessage(
        "Şifre en az 10 karakter olmalı; büyük/küçük harf, rakam ve sembol içermeli.",
      );
      return;
    }

    let apiUrl: string;
    try {
      apiUrl = getApiOrigin();
    } catch {
      setMessage("Sunucu bağlantısı yapılandırılmamış.");
      return;
    }

    setPending(true);
    setMessage(null);
    try {
      const response = await fetch(
        `${apiUrl}/api/v1/employee-activations/complete`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(input.data),
        },
      );
      const body = (await response.json()) as ApiFailure | ApiSuccess<unknown>;
      const completed =
        response.ok && "data" in body
          ? completedEmployeeActivationSchema.safeParse(body.data)
          : null;

      if (!completed?.success) {
        setMessage(
          response.status === 400
            ? "Aktivasyon kodu geçersiz, kullanılmış veya süresi dolmuş."
            : "Hesap aktifleştirilemedi. Tekrar deneyin.",
        );
        return;
      }

      const { error } = await getSupabaseClient().auth.signInWithPassword({
        email: completed.data.email,
        password,
      });
      if (error) {
        setMessage(
          "Hesap açıldı ancak oturum başlatılamadı. Giriş ekranını deneyin.",
        );
      }
    } catch {
      setMessage("Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.");
    } finally {
      setPending(false);
    }
  }

  if (!token) {
    return (
      <View style={styles.screen}>
        <View style={styles.headerRow}>
          <View style={styles.headerCopy}>
            <BrandMark />
            <Text style={styles.title}>Yöneticinizin QR kodunu tarayın.</Text>
          </View>
          <PressableSurface
            accessibilityLabel="Aktivasyonu kapat"
            onPress={onCancel}
            style={styles.linkButton}
          >
            <Text style={styles.linkText}>Geri</Text>
          </PressableSurface>
        </View>

        {!permission?.granted ? (
          <View style={styles.permissionCard}>
            <Text style={styles.description}>
              Tek kullanımlık aktivasyon kodunu taramak için kamera izni
              gerekir.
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
          <View style={styles.cameraFrame}>
            <CameraView
              barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
              onBarcodeScanned={({ data }) => scan(data)}
              style={styles.camera}
            />
            <View pointerEvents="none" style={styles.scanGuide} />
          </View>
        )}
        {message ? <Text style={styles.error}>{message}</Text> : null}
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={styles.formScreen}
    >
      <ScrollView
        contentContainerStyle={styles.formContent}
        keyboardShouldPersistTaps="handled"
      >
        <BrandMark />
        <Text style={styles.title}>Şifrenizi oluşturun.</Text>
        <Text style={styles.description}>
          Bu QR ilk başarılı aktivasyondan sonra tekrar kullanılamaz.
        </Text>

        <View style={styles.formCard}>
          <Text style={styles.label}>Yeni şifre</Text>
          <PasswordInput
            accessibilityLabel="Yeni şifre"
            autoCapitalize="none"
            autoComplete="new-password"
            editable={!pending}
            onChangeText={setPassword}
            containerStyle={{ marginBottom: 18 }}
            value={password}
          />
          <Text style={styles.label}>Yeni şifre (tekrar)</Text>
          <PasswordInput
            accessibilityLabel="Yeni şifre tekrarı"
            autoCapitalize="none"
            autoComplete="new-password"
            editable={!pending}
            onChangeText={setConfirmation}
            containerStyle={{ marginBottom: 18 }}
            value={confirmation}
          />
          {message ? <Text style={styles.error}>{message}</Text> : null}
          <PressableSurface
            accessibilityLabel="Hesabı aktifleştir"
            disabled={pending}
            onPress={activate}
            style={[styles.primaryButton, pending && styles.disabled]}
          >
            {pending ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text style={styles.primaryButtonText}>Hesabı aktifleştir</Text>
            )}
          </PressableSurface>
          <PressableSurface
            accessibilityLabel="Başka QR tara"
            disabled={pending}
            onPress={() => {
              setToken(null);
              setScanning(true);
              setMessage(null);
            }}
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>Başka QR tara</Text>
          </PressableSurface>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.canvas,
    flex: 1,
    padding: 24,
    paddingTop: 64,
  },
  formScreen: {
    backgroundColor: colors.canvas,
    flex: 1,
  },
  formContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingBottom: 32,
    paddingHorizontal: 24,
    paddingTop: 32,
  },
  headerRow: { flexDirection: "row", gap: 16 },
  headerCopy: { flex: 1 },
  title: {
    color: colors.ink,
    fontFamily: fonts.bold,
    fontSize: 30,
    fontWeight: "700",
    letterSpacing: -0.8,
    lineHeight: 37,
    marginTop: 10,
  },
  description: {
    color: colors.muted,
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 23,
    marginTop: 12,
  },
  linkButton: { paddingHorizontal: 8, paddingVertical: 6 },
  linkText: { color: colors.accent, fontFamily: fonts.semibold, fontSize: 14 },
  cameraFrame: {
    borderRadius: 28,
    flex: 1,
    marginTop: 28,
    maxHeight: 520,
    overflow: "hidden",
    position: "relative",
  },
  camera: { flex: 1 },
  scanGuide: {
    borderColor: "#ffffff",
    borderRadius: 24,
    borderWidth: 3,
    height: 240,
    left: "50%",
    marginLeft: -120,
    marginTop: -120,
    position: "absolute",
    top: "50%",
    width: 240,
  },
  permissionCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    marginTop: 28,
    padding: 24,
  },
  formCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    marginTop: 28,
    padding: 24,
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
    fontSize: 16,
    height: 50,
    marginBottom: 18,
    paddingHorizontal: 14,
  },
  primaryButton: {
    alignItems: "center",
    backgroundColor: colors.brand,
    borderRadius: 12,
    height: 50,
    justifyContent: "center",
    marginTop: 20,
  },
  primaryButtonText: { color: "#ffffff", fontFamily: fonts.bold, fontSize: 15 },
  secondaryButton: { alignItems: "center", padding: 14 },
  secondaryButtonText: {
    color: colors.muted,
    fontFamily: fonts.semibold,
    fontSize: 14,
  },
  error: {
    backgroundColor: "#fef2f2",
    borderRadius: 10,
    color: "#991b1b",
    fontSize: 14,
    lineHeight: 20,
    marginTop: 14,
    padding: 12,
  },
  disabled: { opacity: 0.5 },
});
