import { Image, StyleSheet, Text, View } from "react-native";

import { colors, fonts } from "./tokens";

export function BrandMark() {
  return (
    <View
      accessibilityLabel="Ekiple"
      accessibilityRole="image"
      style={styles.brand}
    >
      <Image source={require("../../assets/ekiple.png")} style={styles.mark} />
      <Text style={styles.name}>Ekiple</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  brand: { alignItems: "center", flexDirection: "row", gap: 10 },
  mark: {
    alignItems: "center",
    backgroundColor: colors.brand,
    borderRadius: 10,
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  name: {
    color: colors.ink,
    fontFamily: fonts.semibold,
    fontSize: 28,
    letterSpacing: -1,
  },
});
