import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { supabase } from "../../lib/supabase";
import { ActivationScreen } from "./ActivationScreen";

export function LoginScreen() {
  const [showActivation, setShowActivation] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleLogin() {
    setIsSubmitting(true);
    setErrorMessage(null);

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      setErrorMessage("E-posta adresi veya parola hatalı.");
      setIsSubmitting(false);
    }
  }

  if (showActivation) {
    return <ActivationScreen onCancel={() => setShowActivation(false)} />;
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={styles.container}
    >
      <View style={styles.brandBlock}>
        <Text style={styles.eyebrow}>ÇALIŞAN YÖNETİMİ</Text>
        <Text style={styles.title}>İş gününüz burada başlar.</Text>
        <Text style={styles.description}>
          Vardiyanızı ve çalışma durumunuzu güvenli hesabınızdan takip edin.
        </Text>
      </View>

      <View style={styles.formCard}>
        <Text style={styles.formTitle}>Giriş yap</Text>

        <Text style={styles.label}>E-posta adresi</Text>
        <TextInput
          autoCapitalize="none"
          autoComplete="email"
          editable={!isSubmitting}
          keyboardType="email-address"
          onChangeText={setEmail}
          placeholder="ornek@isletme.com"
          style={styles.input}
          value={email}
        />

        <Text style={styles.label}>Parola</Text>
        <TextInput
          autoCapitalize="none"
          autoComplete="current-password"
          editable={!isSubmitting}
          onChangeText={setPassword}
          secureTextEntry
          style={styles.input}
          value={password}
        />

        {errorMessage ? (
          <Text accessibilityLiveRegion="polite" style={styles.errorMessage}>
            {errorMessage}
          </Text>
        ) : null}

        <Pressable
          disabled={isSubmitting || !email.trim() || password.length < 10}
          onPress={handleLogin}
          style={({ pressed }) => [
            styles.button,
            pressed && styles.buttonPressed,
            (isSubmitting || !email.trim() || password.length < 10) &&
              styles.buttonDisabled,
          ]}
        >
          {isSubmitting ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text style={styles.buttonText}>Giriş yap</Text>
          )}
        </Pressable>
        <Pressable
          disabled={isSubmitting}
          onPress={() => setShowActivation(true)}
          style={styles.activationButton}
        >
          <Text style={styles.activationButtonText}>
            İlk giriş için aktivasyon QR&apos;ı tara
          </Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f1f5f9",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  brandBlock: {
    marginBottom: 32,
  },
  eyebrow: {
    color: "#0369a1",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 2,
  },
  title: {
    color: "#0f172a",
    fontSize: 34,
    fontWeight: "700",
    letterSpacing: -1,
    lineHeight: 40,
    marginTop: 12,
  },
  description: {
    color: "#475569",
    fontSize: 16,
    lineHeight: 24,
    marginTop: 12,
  },
  formCard: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 24,
    borderWidth: 1,
    padding: 24,
  },
  formTitle: {
    color: "#0f172a",
    fontSize: 24,
    fontWeight: "700",
    marginBottom: 22,
  },
  label: {
    color: "#334155",
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 8,
  },
  input: {
    backgroundColor: "#ffffff",
    borderColor: "#cbd5e1",
    borderRadius: 12,
    borderWidth: 1,
    color: "#0f172a",
    fontSize: 16,
    height: 50,
    marginBottom: 18,
    paddingHorizontal: 14,
  },
  errorMessage: {
    backgroundColor: "#fef2f2",
    borderRadius: 10,
    color: "#991b1b",
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 16,
    padding: 12,
  },
  button: {
    alignItems: "center",
    backgroundColor: "#0f172a",
    borderRadius: 12,
    height: 50,
    justifyContent: "center",
  },
  buttonPressed: {
    backgroundColor: "#1e293b",
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "700",
  },
  activationButton: {
    alignItems: "center",
    paddingHorizontal: 12,
    paddingTop: 18,
  },
  activationButtonText: {
    color: "#047857",
    fontSize: 14,
    fontWeight: "700",
  },
});
