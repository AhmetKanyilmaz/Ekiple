import type { AuthorizationContext } from "@workforce/contracts";
import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import { supabase } from "../../lib/supabase";
import { ui } from "./ui";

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
  const [message, setMessage] = useState<string | null>(null);
  async function changePassword() {
    const { error } = await supabase.auth.updateUser({ password });
    setMessage(
      error
        ? "Parola değiştirilemedi. En az 10 karakter kullandığınızdan emin olun."
        : "Parolanız güncellendi.",
    );
    if (!error) setPassword("");
  }
  return (
    <View>
      <Text style={ui.eyebrow}>HESABIM</Text>
      <Text style={ui.title}>
        {employee?.fullName ?? context.profile.displayName ?? "Çalışan"}
      </Text>
      <Text style={ui.description}>{context.organization.name}</Text>
      <View style={ui.card}>
        <Text style={ui.cardTitle}>Profil</Text>
        <Text style={ui.muted}>{context.user.email}</Text>
        {employee ? (
          <>
            <Text style={ui.muted}>Çalışan no: {employee.employeeNumber}</Text>
            <Text style={ui.muted}>
              {employee.jobTitle ?? "Görev unvanı belirtilmedi"} ·{" "}
              {employee.status === "ACTIVE" ? "Aktif" : "Pasif"}
            </Text>
          </>
        ) : null}
      </View>
      <View style={ui.card}>
        <Text style={ui.cardTitle}>Parola değiştir</Text>
        <TextInput
          autoCapitalize="none"
          onChangeText={setPassword}
          placeholder="Yeni parola (en az 10 karakter)"
          secureTextEntry
          style={[ui.input, { marginTop: 14 }]}
          value={password}
        />
        {message ? (
          <Text style={message.startsWith("Parolanız") ? ui.success : ui.error}>
            {message}
          </Text>
        ) : null}
        <Pressable
          disabled={password.length < 10}
          onPress={changePassword}
          style={[ui.primaryButton, password.length < 10 && ui.disabled]}
        >
          <Text style={ui.primaryButtonText}>Parolayı güncelle</Text>
        </Pressable>
      </View>
      <Pressable
        onPress={() => supabase.auth.signOut()}
        style={ui.secondaryButton}
      >
        <Text style={ui.dangerButtonText}>Çıkış yap</Text>
      </Pressable>
    </View>
  );
}
