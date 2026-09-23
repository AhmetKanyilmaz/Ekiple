import type { AuthorizationContext } from "@workforce/contracts";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { apiRequest } from "../../lib/api";
import { AttendanceScreen } from "./AttendanceScreen";
import { HistoryScreen } from "./HistoryScreen";
import { NotificationsScreen } from "./NotificationsScreen";
import { ProfileScreen } from "./ProfileScreen";
import { RequestsScreen } from "./RequestsScreen";
import { ShiftsScreen } from "./ShiftsScreen";
import { palette, ui } from "./ui";

type Tab =
  "home" | "shifts" | "history" | "requests" | "notifications" | "profile";
type EmployeeSummary = {
  id: string;
  fullName: string;
  employeeNumber: string;
  jobTitle: string | null;
  status: "ACTIVE" | "INACTIVE";
};

const tabs: { id: Tab; label: string; symbol: string }[] = [
  { id: "home", label: "Devam", symbol: "●" },
  { id: "shifts", label: "Vardiya", symbol: "◷" },
  { id: "history", label: "Geçmiş", symbol: "≡" },
  { id: "requests", label: "Talep", symbol: "✎" },
  { id: "profile", label: "Profilim", symbol: "◇" },
];

export function SessionScreen({ context }: { context: AuthorizationContext }) {
  const [tab, setTab] = useState<Tab>("home");
  const [employee, setEmployee] = useState<EmployeeSummary | null | undefined>(
    undefined,
  );
  useEffect(() => {
    apiRequest<{ employee: EmployeeSummary | null }>("/api/v1/mobile/bootstrap")
      .then((data) => setEmployee(data.employee))
      .catch(() => setEmployee(null));
  }, []);
  if (employee === undefined)
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={palette.emerald} size="large" />
        <Text style={ui.muted}>Çalışan profili hazırlanıyor…</Text>
      </View>
    );
  const isActive = employee?.status === "ACTIVE";

  return (
    <SafeAreaView edges={["top", "left", "right", "bottom"]} style={ui.screen}>
      <View style={styles.brand}>
        <View>
          <Text style={styles.brandName}>Çalışan Yönetimi</Text>
          <Text style={styles.organization}>{context.organization.name}</Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable
            accessibilityLabel="Bildirimleri aç"
            accessibilityRole="button"
            onPress={() => setTab("notifications")}
            style={[
              styles.headerButton,
              tab === "notifications" && styles.activeHeaderButton,
            ]}
          >
            <Text style={styles.headerButtonText}>Bildirim</Text>
          </Pressable>
          <Pressable
            accessibilityLabel="Profilimi aç"
            accessibilityRole="button"
            onPress={() => setTab("profile")}
            style={styles.avatar}
          >
            <Text style={styles.avatarText}>
              {(employee?.fullName ?? context.user.email ?? "Çalışan")
                .slice(0, 1)
                .toUpperCase()}
            </Text>
          </Pressable>
        </View>
      </View>
      <ScrollView
        contentContainerStyle={ui.content}
        keyboardShouldPersistTaps="handled"
        style={styles.scroller}
      >
        {tab === "home" ? <AttendanceScreen isActive={isActive} /> : null}
        {tab === "shifts" ? <ShiftsScreen /> : null}
        {tab === "history" ? <HistoryScreen /> : null}
        {tab === "requests" ? <RequestsScreen isActive={isActive} /> : null}
        {tab === "notifications" ? <NotificationsScreen /> : null}
        {tab === "profile" ? (
          <ProfileScreen context={context} employee={employee} />
        ) : null}
      </ScrollView>
      <View accessibilityRole="tablist" style={styles.tabs}>
        {tabs.map((item) => (
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === item.id }}
            key={item.id}
            onPress={() => setTab(item.id)}
            style={[styles.tab, tab === item.id && styles.activeTab]}
          >
            <Text style={[styles.symbol, tab === item.id && styles.activeText]}>
              {item.symbol}
            </Text>
            <Text
              style={[styles.tabLabel, tab === item.id && styles.activeText]}
            >
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  loading: {
    alignItems: "center",
    backgroundColor: palette.background,
    flex: 1,
    justifyContent: "center",
  },
  brand: {
    alignItems: "center",
    backgroundColor: "#fff",
    borderBottomColor: palette.border,
    borderBottomWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 13,
  },
  brandName: { color: palette.green, fontSize: 15, fontWeight: "900" },
  organization: { color: palette.muted, fontSize: 11, marginTop: 2 },
  avatar: {
    alignItems: "center",
    backgroundColor: palette.green,
    borderRadius: 18,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  avatarText: { color: "#fff", fontSize: 14, fontWeight: "800" },
  headerActions: { alignItems: "center", flexDirection: "row", gap: 9 },
  headerButton: {
    backgroundColor: "#f1f5f9",
    borderRadius: 11,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  activeHeaderButton: { backgroundColor: "#d1fae5" },
  headerButtonText: { color: palette.green, fontSize: 11, fontWeight: "800" },
  scroller: { flex: 1 },
  tabs: {
    backgroundColor: "#fff",
    borderTopColor: palette.border,
    borderTopWidth: 1,
    flexDirection: "row",
    paddingHorizontal: 6,
    paddingVertical: 7,
  },
  tab: {
    alignItems: "center",
    borderRadius: 12,
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 2,
    paddingVertical: 7,
  },
  activeTab: { backgroundColor: "#ecfdf5" },
  symbol: { color: palette.muted, fontSize: 17, fontWeight: "800" },
  tabLabel: {
    color: palette.muted,
    fontSize: 10,
    fontWeight: "700",
    marginTop: 3,
  },
  activeText: { color: palette.emerald },
});
