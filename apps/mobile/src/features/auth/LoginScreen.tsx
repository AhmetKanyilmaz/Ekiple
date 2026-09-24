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

import { supabase } from "../../lib/supabase";
import { BrandMark } from "../../ui/BrandMark";
import { Icon } from "../../ui/Icon";
import { PressableSurface } from "../../ui/PressableSurface";
import { colors, fonts } from "../../ui/tokens";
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
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brandBlock}>
          <BrandMark />
          <Text style={styles.title}>İş gününüz burada başlar.</Text>
          <Text style={styles.description}>
            Vardiyanızı ve çalışma durumunuzu güvenli hesabınızdan takip edin.
          </Text>
        </View>

        <View style={styles.formCard}>
          <Text style={styles.formTitle}>Giriş yap</Text>

          <Text style={styles.label}>E-posta adresi</Text>
          <View style={styles.inputFrame}>
            <Icon color={colors.muted} name="mail" size={19} />
            <TextInput
              accessibilityLabel="E-posta adresi"
              autoCapitalize="none"
              autoComplete="email"
              editable={!isSubmitting}
              keyboardType="email-address"
              onChangeText={setEmail}
              placeholder="ornek@isletme.com"
              style={styles.input}
              value={email}
            />
          </View>

          <Text style={styles.label}>Parola</Text>
          <View style={styles.inputFrame}>
            <Icon color={colors.muted} name="lock-keyhole" size={19} />
            <TextInput
              accessibilityLabel="Parola"
              autoCapitalize="none"
              autoComplete="current-password"
              editable={!isSubmitting}
              onChangeText={setPassword}
              secureTextEntry
              style={styles.input}
              value={password}
            />
          </View>

          {errorMessage ? (
            <Text accessibilityLiveRegion="polite" style={styles.errorMessage}>
              {errorMessage}
            </Text>
          ) : null}

          <PressableSurface
            accessibilityLabel="Giriş yap"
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
          </PressableSurface>
          <PressableSurface
            accessibilityLabel="İlk giriş aktivasyonunu aç"
            disabled={isSubmitting}
            onPress={() => setShowActivation(true)}
            style={styles.activationButton}
          >
            <Text style={styles.activationButtonText}>
              İlk giriş için aktivasyon QR&apos;ı tara
            </Text>
          </PressableSurface>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingBottom: 32,
    paddingHorizontal: 24,
    paddingTop: 32,
  },
  brandBlock: {
    marginBottom: 32,
  },
  title: {
    color: colors.ink,
    fontFamily: fonts.bold,
    fontSize: 34,
    fontWeight: "700",
    letterSpacing: -1,
    lineHeight: 40,
    marginTop: 12,
  },
  description: {
    color: colors.muted,
    fontFamily: fonts.regular,
    fontSize: 16,
    lineHeight: 24,
    marginTop: 12,
  },
  formCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: 16,
    borderWidth: 1,
    padding: 24,
  },
  formTitle: {
    color: colors.ink,
    fontFamily: fonts.bold,
    fontSize: 24,
    fontWeight: "700",
    marginBottom: 22,
  },
  label: {
    color: colors.ink,
    fontFamily: fonts.semibold,
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 8,
  },
  inputFrame: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    height: 50,
    marginBottom: 18,
    paddingHorizontal: 14,
  },
  input: {
    color: colors.ink,
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 16,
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
    backgroundColor: colors.spruce,
    borderRadius: 12,
    height: 50,
    justifyContent: "center",
  },
  buttonPressed: {
    opacity: 0.85,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    color: "#ffffff",
    fontSize: 15,
    fontFamily: fonts.bold,
  },
  activationButton: {
    alignItems: "center",
    paddingHorizontal: 12,
    paddingTop: 18,
  },
  activationButtonText: {
    color: colors.signal,
    fontFamily: fonts.semibold,
    fontSize: 14,
  },
});
