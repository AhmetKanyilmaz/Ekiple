import type { PushDevice, RegisterPushDeviceInput } from "@workforce/contracts";

export type PushOptInResult = "enabled" | "denied" | "unavailable" | "failed";
export type NotificationTarget =
  "shifts" | "requests" | "announcements" | "documents" | "notifications";
export type NotificationDestination = {
  target: NotificationTarget;
  announcementId?: string;
};

type PermissionStatus = "granted" | "denied" | "undetermined";

export type PushNotificationDependencies = {
  deviceLabel: string | null;
  getExpoPushToken: (projectId: string) => Promise<string>;
  getPermissionStatus: () => Promise<PermissionStatus>;
  isAndroidExpoGo: boolean;
  isPhysicalDevice: boolean;
  platform: RegisterPushDeviceInput["platform"] | null;
  projectId: string | null;
  registerDevice: (
    input: RegisterPushDeviceInput,
  ) => Promise<Pick<PushDevice, "id">>;
  requestPermission: () => Promise<PermissionStatus>;
  saveDeviceId: (deviceId: string) => void;
};

export type DisablePushDependencies = {
  clearDeviceId: () => void;
  loadDeviceId: () => string | null;
  revokeDevice: (deviceId: string) => Promise<void>;
};

const PUSH_DEVICE_ID_KEY = "ekiple.push-device-id";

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
    const device = await dependencies.registerDevice({
      expoPushToken,
      platform: dependencies.platform,
      deviceLabel: dependencies.deviceLabel,
    });
    dependencies.saveDeviceId(device.id);
    return "enabled";
  } catch {
    return "failed";
  }
}

export async function disablePushNotifications(
  suppliedDependencies?: DisablePushDependencies,
): Promise<"disabled" | "not_registered" | "failed"> {
  let dependencies: DisablePushDependencies;
  try {
    dependencies = suppliedDependencies ?? (await loadDisableDependencies());
  } catch {
    return "failed";
  }
  const deviceId = dependencies.loadDeviceId();
  if (!deviceId) return "not_registered";
  try {
    await dependencies.revokeDevice(deviceId);
    dependencies.clearDeviceId();
    return "disabled";
  } catch {
    return "failed";
  }
}

export function resolveNotificationTarget(
  payload: unknown,
): NotificationTarget {
  return resolveNotificationDestination(payload).target;
}

export function resolveNotificationDestination(
  payload: unknown,
): NotificationDestination {
  if (!payload || typeof payload !== "object")
    return { target: "notifications" };
  const value = payload as Record<string, unknown>;
  if (
    typeof value.shiftAssignmentId === "string" &&
    (value.target === undefined || value.target === "shift")
  ) {
    return { target: "shifts" };
  }
  if (
    typeof value.leaveRequestId === "string" &&
    (value.target === undefined || value.target === "leave")
  ) {
    return { target: "requests" };
  }
  if (
    value.target === "announcement" &&
    typeof value.announcementId === "string"
  ) {
    return { target: "announcements", announcementId: value.announcementId };
  }
  if (value.target === "document" && typeof value.documentId === "string") {
    return { target: "documents" };
  }
  return { target: "notifications" };
}

export async function observeNotificationResponses(
  onTarget: (target: NotificationDestination) => void,
): Promise<() => void> {
  const Notifications = await import("expo-notifications");
  const initialResponse = Notifications.getLastNotificationResponse();
  if (initialResponse) {
    onTarget(
      resolveNotificationDestination(
        initialResponse.notification.request.content.data,
      ),
    );
  }
  const subscription = Notifications.addNotificationResponseReceivedListener(
    (response) => {
      onTarget(
        resolveNotificationDestination(
          response.notification.request.content.data,
        ),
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
    registerDevice: async (input) =>
      apiModule.apiRequest<PushDevice>("/api/v1/push-devices", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    requestPermission: async () =>
      normalizePermissionStatus(
        (await Notifications.requestPermissionsAsync()).status,
      ),
    saveDeviceId: (deviceId) =>
      localStorage.setItem(PUSH_DEVICE_ID_KEY, deviceId),
  };
}

async function loadDisableDependencies(): Promise<DisablePushDependencies> {
  const apiModule = await import("./api");
  return {
    clearDeviceId: () => localStorage.removeItem(PUSH_DEVICE_ID_KEY),
    loadDeviceId: () => localStorage.getItem(PUSH_DEVICE_ID_KEY),
    revokeDevice: async (deviceId) => {
      await apiModule.apiRequest(`/api/v1/push-devices/${deviceId}`, {
        method: "DELETE",
      });
    },
  };
}

function normalizePermissionStatus(status: string): PermissionStatus {
  if (status === "granted" || status === "denied") return status;
  return "undetermined";
}
