import { StyleSheet, Text, View } from "react-native";

import { colors, fonts } from "./tokens";

export function EmptyState({
  description,
  title,
}: {
  description: string;
  title: string;
}) {
  return (
    <View style={styles.empty}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.description}>{description}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: {
    alignItems: "center",
    borderColor: colors.line,
    borderRadius: 14,
    borderStyle: "dashed",
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingVertical: 28,
  },
  title: { color: colors.ink, fontFamily: fonts.semibold, fontSize: 15 },
  description: {
    color: colors.muted,
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 5,
    textAlign: "center",
  },
});
