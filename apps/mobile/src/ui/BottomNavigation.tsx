import { StyleSheet, Text, View } from "react-native";

import { Icon } from "./Icon";
import { getTabAccessibilityState, mobileTabs, type TabId } from "./navigation";
import { PressableSurface } from "./PressableSurface";
import { colors, fonts } from "./tokens";

export function BottomNavigation({
  activeTab,
  onTabChange,
}: {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
}) {
  return (
    <View accessibilityRole="tablist" style={styles.navigation}>
      {mobileTabs.map((item) => {
        const active = activeTab === item.id;
        return (
          <PressableSurface
            accessibilityLabel={item.label}
            accessibilityRole="tab"
            accessibilityState={getTabAccessibilityState(activeTab, item.id)}
            key={item.id}
            onPress={() => onTabChange(item.id)}
            style={[styles.tab, active ? styles.activeTab : null]}
          >
            <View
              style={[styles.indicator, active ? styles.activeIndicator : null]}
            />
            <Icon
              color={active ? colors.accent : colors.muted}
              name={item.icon}
              size={21}
            />
            <Text style={[styles.label, active ? styles.activeLabel : null]}>
              {item.label}
            </Text>
          </PressableSurface>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  navigation: {
    backgroundColor: colors.surface,
    borderTopColor: colors.line,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    paddingHorizontal: 4,
    paddingTop: 2,
  },
  tab: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
    paddingBottom: 5,
    paddingTop: 3,
  },
  indicator: {
    backgroundColor: "transparent",
    borderRadius: 2,
    height: 3,
    marginBottom: 5,
    width: 24,
  },
  activeIndicator: { backgroundColor: colors.cyan },
  activeTab: { backgroundColor: colors.brandSoft, borderRadius: 12 },
  label: {
    color: colors.muted,
    fontFamily: fonts.medium,
    fontSize: 10,
    marginTop: 3,
  },
  activeLabel: { color: colors.accent, fontFamily: fonts.semibold },
});
