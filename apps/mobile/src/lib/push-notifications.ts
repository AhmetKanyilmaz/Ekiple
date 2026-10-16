import type { RegisterPushDeviceInput } from "@workforce/contracts";

export type PushOptInResult = "enabled" | "denied" | "unavailable" | "failed";
export type NotificationTarget =
  "shifts" | "requests" | "announcements" | "documents" | "notifications";

type PermissionStatus = "granted" | "denied" | "undetermined";

export type PushNotificationDependencies = {
  deviceLabel: string | null;
  getExpoPushToken: (projectId: string) => Promise<string>;
  getPermissionStatus: () => Promise<PermissionStatus>;
  isAndroidExpoGo: boolean;
  isPhysicalDevice: boolean;
  platform: RegisterPushDeviceInput["platform"] | null;
  projectId: string | null;
  registerDevice: (input: RegisterPushDeviceInput) => Promise<void>;
  requestPermission: () => Promise<PermissionStatus>;
};

export async function enablePushNotifications(
  suppliedDependencies?: PushNotificationDependencies,
): Promise<PushOptInResult> {
  let dependencies: PushNotificationDependencies;
  try {
    dependencies = suppliedDependencies ?? (await loadExpoDependencies());
  } catch {
    return "unavailable";
  }

  if (
    !dependencies.isPhysicalDevice ||
    dependencies.isAndroidExpoGo ||
    !dependencies.projectId ||
    !dependencies.platform
  ) {
    return "unavailable";
  }

  try {
    let permission = await dependencies.getPermissionStatus();
    if (permission !== "granted") {
      permission = await dependencies.requestPermission();
    }
    if (permission !== "granted") return "denied";

    const expoPushToken = await dependencies.getExpoPushToken(
      dependencies.projectId,
    );
    await dependencies.registerDevice({
      expoPushToken,
      platform: dependencies.platform,
      deviceLabel: dependencies.deviceLabel,
    });
    return "enabled";
  } catch {
    return "failed";
  }
}

export function resolveNotificationTarget(
  payload: unknown,
): NotificationTarget {
  if (!payload || typeof payload !== "object") return "notifications";
  const value = payload as Record<string, unknown>;
  if (value.target === "shift" && typeof value.shiftAssignmentId === "string") {
    return "shifts";
  }
  if (value.target === "leave" && typeof value.leaveRequestId === "string") {
    return "requests";
  }
  if (
    value.target === "announcement" &&
    typeof value.announcementId === "string"
  ) {
    return "announcements";
  }
  if (value.target === "document" && typeof value.documentId === "string") {
    return "documents";
  }
  return "notifications";
}

export async function observeNotificationResponses(
  onTarget: (target: NotificationTarget) => void,
): Promise<() => void> {
  const Notifications = await import("expo-notifications");
  const initialResponse = Notifications.getLastNotificationResponse();
  if (initialResponse) {
    onTarget(
      resolveNotificationTarget(
        initialResponse.notification.request.content.data,
      ),
    );
  }
  const subscription = Notifications.addNotificationResponseReceivedListener(
    (response) => {
      onTarget(
        resolveNotificationTarget(response.notification.request.content.data),
      );
    },
  );
  return () => subscription.remove();
}

async function loadExpoDependencies(): Promise<PushNotificationDependencies> {
  const [Notifications, Device, ConstantsModule, ReactNative, apiModule] =
    await Promise.all([
      import("expo-notifications"),
      import("expo-device"),
      import("expo-constants"),
      import("react-native"),
      import("./api"),
    ]);
  const Constants = ConstantsModule.default;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  const platform =
    ReactNative.Platform.OS === "ios"
      ? "IOS"
      : ReactNative.Platform.OS === "android"
        ? "ANDROID"
        : null;

  return {
    deviceLabel: Device.deviceName,
    getExpoPushToken: async (explicitProjectId) =>
      (
        await Notifications.getExpoPushTokenAsync({
          projectId: explicitProjectId,
        })
      ).data,
    getPermissionStatus: async () =>
      normalizePermissionStatus(
        (await Notifications.getPermissionsAsync()).status,
      ),
    isAndroidExpoGo:
      ReactNative.Platform.OS === "android" &&
      Constants.appOwnership === "expo",
    isPhysicalDevice: Device.isDevice,
    platform,
    projectId: typeof projectId === "string" ? projectId : null,
    registerDevice: async (input) => {
      await apiModule.apiRequest("/api/v1/push-devices", {
        method: "POST",
        body: JSON.stringify(input),
      });
    },
    requestPermission: async () =>
      normalizePermissionStatus(
        (await Notifications.requestPermissionsAsync()).status,
      ),
  };
}

function normalizePermissionStatus(status: string): PermissionStatus {
  if (status === "granted" || status === "denied") return status;
  return "undetermined";
}
