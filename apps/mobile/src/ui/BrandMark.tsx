import { StyleSheet, Text, View } from "react-native";

import { Icon } from "./Icon";
import { colors, fonts } from "./tokens";

export function BrandMark() {
  return (
    <View
      accessibilityLabel="Çalışan Yönetimi"
      accessibilityRole="image"
      style={styles.brand}
    >
      <View style={styles.mark}>
        <Icon color="#ffffff" name="scan-line" size={20} />
      </View>
      <Text style={styles.name}>Çalışan Yönetimi</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  brand: { alignItems: "center", flexDirection: "row", gap: 10 },
  mark: {
    alignItems: "center",
    backgroundColor: colors.spruce,
    borderRadius: 10,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  name: { color: colors.ink, fontFamily: fonts.semibold, fontSize: 14 },
});
