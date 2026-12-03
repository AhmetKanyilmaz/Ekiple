import type { PropsWithChildren } from "react";
import { StyleSheet, Text, View } from "react-native";

import { colors, fonts } from "./tokens";

const tones = {
  neutral: { background: "#eef2f8", foreground: colors.muted },
  success: { background: colors.successSoft, foreground: colors.success },
  warning: { background: colors.warningSoft, foreground: "#91500d" },
  danger: { background: colors.dangerSoft, foreground: colors.danger },
} as const;

export function StatusBadge({
  children,
  tone = "neutral",
}: PropsWithChildren<{ tone?: keyof typeof tones }>) {
  const value = tones[tone];
  return (
    <View style={[styles.badge, { backgroundColor: value.background }]}>
      <View style={[styles.dot, { backgroundColor: value.foreground }]} />
      <Text style={[styles.text, { color: value.foreground }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: "center",
    alignSelf: "flex-start",
    borderRadius: 999,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  dot: { borderRadius: 3, height: 6, width: 6 },
  text: { fontFamily: fonts.semibold, fontSize: 11 },
});
