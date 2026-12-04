import {
  strongPasswordSchema,
  type AuthorizationContext,
} from "@workforce/contracts";
import { useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";

import { clearInstallationConfig } from "../../lib/installation-config";
import { getSupabaseClient } from "../../lib/supabase";
import { disablePushNotifications } from "../../lib/push-notifications";
import { Icon } from "../../ui/Icon";
import { InfoRow } from "../../ui/InfoRow";
import { PressableSurface } from "../../ui/PressableSurface";
import { PasswordInput } from "../../ui/PasswordInput";
import { StatusBadge } from "../../ui/StatusBadge";
import { colors, fonts } from "../../ui/tokens";
import { palette, ui } from "./ui";

export function ProfileScreen({
  context,
  employee,
  onDocumentsPress,
  onResetServerPress,
}: {
  context: AuthorizationContext;
  employee: {
    fullName: string;
    employeeNumber: string;
    jobTitle: string | null;
    status: "ACTIVE" | "INACTIVE";
  } | null;
  onDocumentsPress: () => void;
  onResetServerPress: () => void;
}) {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function changePassword() {
    if (!strongPasswordSchema.safeParse(password).success) {
      setMessage(
        "Parola en az 10 karakter; büyük-küçük harf, rakam ve sembol içermelidir.",
      );
      return;
    }
    if (password !== confirmation) {
      setMessage("Parolalar birbiriyle eşleşmiyor.");
      return;
    }

    setPending(true);
    const { error } = await getSupabaseClient().auth.updateUser({ password });
    setPending(false);
    setMessage(
      error
        ? "Parola değiştirilemedi. Biraz sonra yeniden deneyin."
        : "Parolanız güncellendi.",
    );
    if (!error) {
      setPassword("");
      setConfirmation("");
    }
  }

  function confirmSignOut() {
    Alert.alert("Çıkış yapılsın mı?", "Bu cihazdaki oturumunuz kapatılacak.", [
      { text: "Vazgeç", style: "cancel" },
      {
        text: "Çıkış yap",
        style: "destructive",
        onPress: () => void signOutSafely(),
      },
    ]);
  }

  function confirmResetServer() {
    Alert.alert(
      "Sunucu bağlantısı sıfırlansın mı?",
      "Oturum kapatılır ve bu cihazdaki sunucu adresi silinir. Yeniden kullanmak için yeni sunucunun QR kodunu okutmanız gerekir.",
      [
        { text: "Vazgeç", style: "cancel" },
        {
          text: "Bağlantıyı sıfırla",
          style: "destructive",
          onPress: () => void signOutSafely(true),
        },
      ],
    );
  }

  async function signOutSafely(resetServer = false) {
    setPending(true);
    const pushResult = await disablePushNotifications();
    if (pushResult === "failed") {
      setPending(false);
      setMessage(
        "Güvenli çıkış için telefon bildirim kaydı kaldırılamadı. Bağlantınızı kontrol edip tekrar deneyin.",
      );
      return;
    }
    const { error } = await getSupabaseClient().auth.signOut();
    if (error) {
      setPending(false);
      setMessage("Çıkış yapılamadı. Biraz sonra tekrar deneyin.");
      return;
    }
    if (resetServer) {
      await clearInstallationConfig();
      onResetServerPress();
    }
  }

  const displayName =
    employee?.fullName ?? context.profile.displayName ?? "Çalışan";
  const roleLabel =
    context.membership.role === "OWNER"
      ? "İşletme sahibi"
      : context.membership.role === "MANAGER"
        ? "Yönetici"
        : "Çalışan";

  return (
    <View>
      <Text style={ui.title}>Hesap ve güvenlik</Text>
      <Text style={ui.description}>
        Kişisel bilgilerinizi görüntüleyin ve hesabınızı yönetin.
      </Text>

      <View style={styles.identityCard}>
        <View style={styles.largeAvatar}>
          <Text style={styles.largeAvatarText}>
            {displayName.slice(0, 1).toUpperCase()}
          </Text>
        </View>
        <View style={styles.identityText}>
          <Text style={styles.name}>{displayName}</Text>
          <Text style={styles.role}>{roleLabel}</Text>
          <Text style={styles.organization}>{context.organization.name}</Text>
        </View>
      </View>

      <View style={ui.card}>
        <Text style={ui.cardTitle}>Hesap bilgileri</Text>
        <InfoRow label="E-posta" value={context.user.email ?? "Belirtilmedi"} />
        {employee ? (
          <>
            <InfoRow label="Çalışan no" value={employee.employeeNumber} />
            <InfoRow
              label="Görev"
              value={employee.jobTitle ?? "Görev unvanı belirtilmedi"}
            />
            <InfoRow
              label="Hesap durumu"
              value={
                <StatusBadge
                  tone={employee.status === "ACTIVE" ? "success" : "danger"}
                >
                  {employee.status === "ACTIVE" ? "Aktif" : "Pasif"}
                </StatusBadge>
              }
            />
          </>
        ) : null}
      </View>

      <PressableSurface
        accessibilityLabel="Belgelerimi aç"
        onPress={onDocumentsPress}
        style={ui.secondaryButton}
      >
        <Text style={ui.secondaryButtonText}>Belgelerim</Text>
      </PressableSurface>

      <View style={ui.card}>
        <Text style={ui.cardTitle}>Parola değiştir</Text>
        <Text style={ui.muted}>
          Yeni parolanız büyük-küçük harf, rakam ve sembol içermelidir.
        </Text>
        <PasswordInput
          accessibilityLabel="Yeni parola"
          autoCapitalize="none"
          autoComplete="new-password"
          onChangeText={setPassword}
          placeholder="Yeni parola"
          containerStyle={{ marginTop: 14 }}
          editable={!pending}
          value={password}
        />
        <PasswordInput
          accessibilityLabel="Yeni parola tekrarı"
          autoCapitalize="none"
          autoComplete="new-password"
          onChangeText={setConfirmation}
          placeholder="Yeni parola (tekrar)"
          containerStyle={{ marginTop: 10 }}
          editable={!pending}
          value={confirmation}
        />
        {message ? (
          <Text style={message.startsWith("Parolanız") ? ui.success : ui.error}>
            {message}
          </Text>
        ) : null}
        <PressableSurface
          accessibilityLabel="Parolayı güncelle"
          disabled={pending || !password || !confirmation}
          onPress={() => void changePassword()}
          style={[
            ui.primaryButton,
            (pending || !password || !confirmation) && ui.disabled,
          ]}
        >
          <Text style={ui.primaryButtonText}>
            {pending ? "Güncelleniyor…" : "Parolayı güncelle"}
          </Text>
        </PressableSurface>
      </View>

      <PressableSurface
        accessibilityLabel="Çıkış yap"
        accessibilityRole="button"
        onPress={confirmSignOut}
        style={ui.secondaryButton}
      >
        <View style={styles.signOutContent}>
          <Icon color={colors.danger} name="log-out" size={18} />
          <Text style={ui.dangerButtonText}>Çıkış yap</Text>
        </View>
      </PressableSurface>
      <PressableSurface
        accessibilityLabel="Sunucu bağlantısını sıfırla"
        disabled={pending}
        onPress={confirmResetServer}
        style={ui.secondaryButton}
      >
        <Text style={ui.dangerButtonText}>Sunucu bağlantısını sıfırla</Text>
      </PressableSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  identityCard: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 22,
    flexDirection: "row",
    marginTop: 18,
    padding: 20,
  },
  largeAvatar: {
    alignItems: "center",
    backgroundColor: "#dbeafe",
    borderRadius: 28,
    height: 56,
    justifyContent: "center",
    width: 56,
  },
  largeAvatarText: {
    color: palette.primary,
    fontFamily: fonts.bold,
    fontSize: 22,
  },
  identityText: { flex: 1, marginLeft: 14 },
  name: { color: colors.ink, fontFamily: fonts.bold, fontSize: 19 },
  role: {
    color: colors.accent,
    fontFamily: fonts.semibold,
    fontSize: 13,
    marginTop: 3,
  },
  organization: { color: colors.muted, fontSize: 12, marginTop: 3 },
  signOutContent: { alignItems: "center", flexDirection: "row", gap: 8 },
});
