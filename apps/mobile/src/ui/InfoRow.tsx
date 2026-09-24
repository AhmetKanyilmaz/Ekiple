import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { colors, fonts } from "./tokens";

export function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      {typeof value === "string" ? (
        <Text style={styles.value}>{value}</Text>
      ) : (
        value
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: "center",
    borderBottomColor: colors.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
    minHeight: 48,
    paddingVertical: 10,
  },
  label: { color: colors.muted, fontFamily: fonts.regular, fontSize: 13 },
  value: {
    color: colors.ink,
    flexShrink: 1,
    fontFamily: fonts.medium,
    fontSize: 13,
    textAlign: "right",
  },
});
