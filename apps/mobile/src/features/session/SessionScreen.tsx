import type { AuthorizationContext } from "@workforce/contracts";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { supabase } from "../../lib/supabase";

type SessionScreenProps = {
  context: AuthorizationContext;
};

const roleLabels = {
  OWNER: "İşletme sahibi",
  MANAGER: "Yönetici",
  EMPLOYEE: "Çalışan",
} as const;

export function SessionScreen({ context }: SessionScreenProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.eyebrow}>{context.organization.name}</Text>
      <Text style={styles.title}>
        Merhaba, {context.profile.displayName ?? context.user.email}
      </Text>
      <Text style={styles.role}>{roleLabels[context.membership.role]}</Text>

      <View style={styles.statusCard}>
        <Text style={styles.statusTitle}>Güvenli oturum hazır</Text>
        <Text style={styles.statusDescription}>
          Vardiya ve attendance işlemleri sonraki geliştirme fazlarında bu
          ekrana eklenecek.
        </Text>
      </View>

      <Pressable
        onPress={() => supabase.auth.signOut()}
        style={({ pressed }) => [
          styles.logoutButton,
          pressed && styles.logoutButtonPressed,
        ]}
      >
        <Text style={styles.logoutText}>Çıkış yap</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f1f5f9",
    paddingHorizontal: 24,
    paddingTop: 72,
  },
  eyebrow: {
    color: "#0369a1",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1.8,
    textTransform: "uppercase",
  },
  title: {
    color: "#0f172a",
    fontSize: 30,
    fontWeight: "700",
    letterSpacing: -0.8,
    lineHeight: 38,
    marginTop: 12,
  },
  role: {
    color: "#64748b",
    fontSize: 15,
    marginTop: 6,
  },
  statusCard: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 22,
    borderWidth: 1,
    marginTop: 36,
    padding: 24,
  },
  statusTitle: {
    color: "#0f172a",
    fontSize: 18,
    fontWeight: "700",
  },
  statusDescription: {
    color: "#475569",
    fontSize: 15,
    lineHeight: 23,
    marginTop: 8,
  },
  logoutButton: {
    alignItems: "center",
    borderColor: "#cbd5e1",
    borderRadius: 12,
    borderWidth: 1,
    height: 48,
    justifyContent: "center",
    marginTop: 20,
  },
  logoutButtonPressed: {
    backgroundColor: "#e2e8f0",
  },
  logoutText: {
    color: "#334155",
    fontSize: 15,
    fontWeight: "600",
  },
});
