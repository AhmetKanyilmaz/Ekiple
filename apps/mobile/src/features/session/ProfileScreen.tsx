import {
  strongPasswordSchema,
  type AuthorizationContext,
} from "@workforce/contracts";
import { useState } from "react";
import { Alert, StyleSheet, Text, TextInput, View } from "react-native";

import { supabase } from "../../lib/supabase";
import { Icon } from "../../ui/Icon";
import { InfoRow } from "../../ui/InfoRow";
import { PressableSurface } from "../../ui/PressableSurface";
import { StatusBadge } from "../../ui/StatusBadge";
import { colors, fonts } from "../../ui/tokens";
import { palette, ui } from "./ui";

export function ProfileScreen({
  context,
  employee,
}: {
  context: AuthorizationContext;
  employee: {
    fullName: string;
    employeeNumber: string;
    jobTitle: string | null;
    status: "ACTIVE" | "INACTIVE";
  } | null;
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
    const { error } = await supabase.auth.updateUser({ password });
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
        onPress: () => void supabase.auth.signOut(),
      },
    ]);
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

      <View style={ui.card}>
        <Text style={ui.cardTitle}>Parola değiştir</Text>
        <Text style={ui.muted}>
          Yeni parolanız büyük-küçük harf, rakam ve sembol içermelidir.
        </Text>
        <TextInput
          accessibilityLabel="Yeni parola"
          autoCapitalize="none"
          autoComplete="new-password"
          onChangeText={setPassword}
          placeholder="Yeni parola"
          secureTextEntry
          style={[ui.input, { marginTop: 14 }]}
          value={password}
        />
        <TextInput
          accessibilityLabel="Yeni parola tekrarı"
          autoCapitalize="none"
          autoComplete="new-password"
          onChangeText={setConfirmation}
          placeholder="Yeni parola (tekrar)"
          secureTextEntry
          style={[ui.input, { marginTop: 10 }]}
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
    </View>
  );
}

const styles = StyleSheet.create({
  identityCard: {
    alignItems: "center",
    backgroundColor: palette.green,
    borderRadius: 22,
    flexDirection: "row",
    marginTop: 18,
    padding: 20,
  },
  largeAvatar: {
    alignItems: "center",
    backgroundColor: "#d1fae5",
    borderRadius: 28,
    height: 56,
    justifyContent: "center",
    width: 56,
  },
  largeAvatarText: {
    color: palette.green,
    fontFamily: fonts.bold,
    fontSize: 22,
  },
  identityText: { flex: 1, marginLeft: 14 },
  name: { color: "#fff", fontFamily: fonts.bold, fontSize: 19 },
  role: {
    color: "#a7f3d0",
    fontFamily: fonts.semibold,
    fontSize: 13,
    marginTop: 3,
  },
  organization: { color: "#d1fae5", fontSize: 12, marginTop: 3 },
  signOutContent: { alignItems: "center", flexDirection: "row", gap: 8 },
});
