import type { Session } from "@supabase/supabase-js";
import type { AuthorizationContext } from "@workforce/contracts";
import {
  IBMPlexSans_400Regular,
  IBMPlexSans_500Medium,
  IBMPlexSans_600SemiBold,
  IBMPlexSans_700Bold,
  useFonts,
} from "@expo-google-fonts/ibm-plex-sans";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import {
  initialWindowMetrics,
  SafeAreaProvider,
} from "react-native-safe-area-context";

import { LoginScreen } from "./src/features/auth/LoginScreen";
import { SessionScreen } from "./src/features/session/SessionScreen";
import { fetchAuthorizationContext } from "./src/lib/api";
import { supabase } from "./src/lib/supabase";
import { colors, fonts } from "./src/ui/tokens";

export default function App() {
  const [fontsLoaded] = useFonts({
    IBMPlexSans_400Regular,
    IBMPlexSans_500Medium,
    IBMPlexSans_600SemiBold,
    IBMPlexSans_700Bold,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [context, setContext] = useState<AuthorizationContext | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function applySession(session: Session | null) {
      if (!session) {
        if (isMounted) {
          setContext(null);
          setSessionError(null);
          setIsLoading(false);
        }
        return;
      }

      if (isMounted) {
        setIsLoading(true);
        setSessionError(null);
      }

      try {
        const authorizationContext = await fetchAuthorizationContext(
          session.access_token,
        );

        if (isMounted) {
          setContext(authorizationContext);
        }
      } catch {
        if (isMounted) {
          setContext(null);
          setSessionError(
            "Hesabınızın işletme erişimi aktif değil. Yöneticinizle görüşün.",
          );
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    supabase.auth.getSession().then(({ data }) => applySession(data.session));
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      void applySession(session);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  if (!fontsLoaded) return <AppLoadingView label="Uygulama hazırlanıyor…" />;

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      {isLoading ? (
        <AppLoadingView label="Oturum doğrulanıyor…" />
      ) : context ? (
        <SessionScreen context={context} />
      ) : (
        <View style={styles.screen}>
          {sessionError ? (
            <Text accessibilityLiveRegion="polite" style={styles.errorMessage}>
              {sessionError}
            </Text>
          ) : null}
          <LoginScreen />
        </View>
      )}
      <StatusBar style="dark" />
    </SafeAreaProvider>
  );
}

function AppLoadingView({ label }: { label: string }) {
  return (
    <View style={styles.centered}>
      <ActivityIndicator color={colors.signal} size="large" />
      <Text style={styles.loadingText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  centered: {
    alignItems: "center",
    backgroundColor: colors.canvas,
    flex: 1,
    justifyContent: "center",
  },
  loadingText: {
    color: colors.muted,
    fontFamily: fonts.medium,
    fontSize: 14,
    marginTop: 14,
  },
  errorMessage: {
    backgroundColor: "#fef2f2",
    color: "#991b1b",
    fontSize: 14,
    left: 24,
    padding: 12,
    position: "absolute",
    right: 24,
    top: 48,
    zIndex: 1,
  },
});
