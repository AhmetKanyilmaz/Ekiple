import type { AuthorizationContext } from "@workforce/contracts";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { apiRequest } from "../../lib/api";
import {
  observeNotificationResponses,
  type NotificationDestination,
} from "../../lib/push-notifications";
import { AppHeader } from "../../ui/AppHeader";
import { BottomNavigation } from "../../ui/BottomNavigation";
import { MotionView } from "../../ui/MotionView";
import type { TabId } from "../../ui/navigation";
import { AttendanceScreen } from "./AttendanceScreen";
import { AnnouncementsScreen } from "./AnnouncementsScreen";
import { HistoryScreen } from "./HistoryScreen";
import { DocumentsScreen } from "./DocumentsScreen";
import { NotificationsScreen } from "./NotificationsScreen";
import { ProfileScreen } from "./ProfileScreen";
import { RequestsScreen } from "./RequestsScreen";
import { ShiftsScreen } from "./ShiftsScreen";
import { palette, ui } from "./ui";

type EmployeeSummary = {
  id: string;
  fullName: string;
  employeeNumber: string;
  jobTitle: string | null;
  status: "ACTIVE" | "INACTIVE";
};

export function SessionScreen({
  context,
  onResetServer,
}: {
  context: AuthorizationContext;
  onResetServer: () => void;
}) {
  const [tab, setTab] = useState<TabId>("home");
  const [announcementId, setAnnouncementId] = useState<string | null>(null);
  const [showDocuments, setShowDocuments] = useState(false);
  const [employee, setEmployee] = useState<EmployeeSummary | null | undefined>(
    undefined,
  );
  useEffect(() => {
    apiRequest<{ employee: EmployeeSummary | null }>("/api/v1/mobile/bootstrap")
      .then((data) => setEmployee(data.employee))
      .catch(() => setEmployee(null));
  }, []);
  useEffect(() => {
    let disposed = false;
    let stopObserving = () => {};
    observeNotificationResponses((target) => {
      if (!disposed) navigateFromNotification(target);
    })
      .then((cleanup) => {
        if (disposed) cleanup();
        else stopObserving = cleanup;
      })
      .catch(() => {
        // Push is optional; in-app notifications remain available.
      });
    return () => {
      disposed = true;
      stopObserving();
    };
  }, []);

  function navigateFromNotification(destination: NotificationDestination) {
    if (destination.target === "shifts") setTab("shifts");
    else if (destination.target === "requests") setTab("requests");
    else if (destination.target === "announcements") {
      setAnnouncementId(destination.announcementId ?? null);
      setTab("announcements");
    } else if (destination.target === "documents") {
      setShowDocuments(true);
      setTab("profile");
    } else setTab("notifications");
  }
  if (employee === undefined)
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={palette.accent} size="large" />
        <Text style={ui.muted}>Çalışan profili hazırlanıyor…</Text>
      </View>
    );
  const isActive = employee?.status === "ACTIVE";
  const profileEmployee = employee ?? null;
  const employeeName = employee?.fullName ?? context.user.email ?? "Çalışan";

  function renderTab() {
    if (showDocuments) {
      return <DocumentsScreen employeeId={employee?.id ?? null} />;
    }
    if (tab === "home") return <AttendanceScreen isActive={isActive} />;
    if (tab === "shifts") return <ShiftsScreen />;
    if (tab === "history") return <HistoryScreen />;
    if (tab === "requests") return <RequestsScreen isActive={isActive} />;
    if (tab === "notifications") {
      return <NotificationsScreen onNavigate={navigateFromNotification} />;
    }
    if (tab === "announcements") {
      return <AnnouncementsScreen initialAnnouncementId={announcementId} />;
    }
    return (
      <ProfileScreen
        context={context}
        employee={profileEmployee}
        onDocumentsPress={() => setShowDocuments(true)}
        onResetServerPress={onResetServer}
      />
    );
  }

  return (
    <SafeAreaView edges={["top", "left", "right", "bottom"]} style={ui.screen}>
      <AppHeader
        activeTab={tab}
        employeeName={employeeName}
        onNotificationsPress={() => {
          setShowDocuments(false);
          setTab("notifications");
        }}
        onProfilePress={() => {
          setShowDocuments(false);
          setTab("profile");
        }}
        organizationName={context.organization.name}
      />
      <ScrollView
        contentContainerStyle={ui.content}
        keyboardShouldPersistTaps="handled"
        style={styles.scroller}
      >
        <MotionView motionKey={tab}>{renderTab()}</MotionView>
      </ScrollView>
      <BottomNavigation
        activeTab={tab}
        onTabChange={(nextTab) => {
          setShowDocuments(false);
          setTab(nextTab);
        }}
      />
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
  scroller: { flex: 1 },
});
