import { Image, StyleSheet, Text, View } from "react-native";

import { Icon } from "./Icon";
import { getHeaderActionAccessibilityState, type TabId } from "./navigation";
import { PressableSurface } from "./PressableSurface";
import { colors, fonts } from "./tokens";

export function AppHeader({
  activeTab,
  employeeName,
  onNotificationsPress,
  onProfilePress,
  organizationName,
}: {
  activeTab: TabId;
  employeeName: string;
  onNotificationsPress: () => void;
  onProfilePress: () => void;
  organizationName: string;
}) {
  return (
    <View style={styles.header}>
      <Image
        accessibilityLabel="Ekiple"
        source={require("../../assets/ekiple.png")}
        style={{ width: 40, height: 40, borderRadius: 11 }}
      />
      <View style={styles.identity}>
        <Text numberOfLines={1} style={styles.organization}>
          {organizationName}
        </Text>
        <Text numberOfLines={1} style={styles.employee}>
          {employeeName}
        </Text>
      </View>
      <View style={styles.actions}>
        <PressableSurface
          accessibilityLabel="Bildirimleri aç"
          accessibilityRole="button"
          accessibilityState={getHeaderActionAccessibilityState(
            activeTab,
            "notifications",
          )}
          onPress={onNotificationsPress}
          style={[
            styles.iconButton,
            activeTab === "notifications" ? styles.activeButton : null,
          ]}
        >
          <Icon
            color={activeTab === "notifications" ? colors.accent : colors.muted}
            name="bell"
            size={20}
          />
        </PressableSurface>
        <PressableSurface
          accessibilityLabel="Profilimi aç"
          accessibilityRole="button"
          accessibilityState={getHeaderActionAccessibilityState(
            activeTab,
            "profile",
          )}
          onPress={onProfilePress}
          style={[
            styles.iconButton,
            activeTab === "profile" ? styles.activeButton : null,
          ]}
        >
          <Icon
            color={activeTab === "profile" ? colors.accent : colors.muted}
            name="user-round"
            size={20}
          />
        </PressableSurface>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderBottomColor: colors.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  identity: { flex: 1, minWidth: 0 },
  organization: { color: colors.ink, fontFamily: fonts.semibold, fontSize: 15 },
  employee: {
    color: colors.muted,
    fontFamily: fonts.regular,
    fontSize: 11,
    marginTop: 2,
  },
  actions: { flexDirection: "row", gap: 6 },
  iconButton: {
    alignItems: "center",
    borderRadius: 10,
    justifyContent: "center",
  },
  activeButton: { backgroundColor: colors.brandSoft },
});
