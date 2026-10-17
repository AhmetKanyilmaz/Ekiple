import { describe, expect, test, vi } from "vitest";

import {
  disablePushNotifications,
  enablePushNotifications,
  resolveNotificationDestination,
  resolveNotificationTarget,
  type PushNotificationDependencies,
} from "./push-notifications";

function dependencies(
  overrides: Partial<PushNotificationDependencies> = {},
): PushNotificationDependencies {
  return {
    deviceLabel: "Ahmet'in iPhone'u",
    getExpoPushToken: vi.fn().mockResolvedValue("ExpoPushToken[test_token]"),
    getPermissionStatus: vi.fn().mockResolvedValue("undetermined"),
    isAndroidExpoGo: false,
    isPhysicalDevice: true,
    platform: "IOS",
    projectId: "4ce18338-f8ef-4387-a227-33c5d8e83b63",
    registerDevice: vi.fn().mockResolvedValue({ id: "device-1" }),
    requestPermission: vi.fn().mockResolvedValue("granted"),
    saveDeviceId: vi.fn(),
    ...overrides,
  };
}

describe("enablePushNotifications", () => {
  test("registers a physical device after the user grants permission", async () => {
    const registerDevice = vi.fn().mockResolvedValue({ id: "device-1" });
    const saveDeviceId = vi.fn();
    const result = await enablePushNotifications(
      dependencies({ registerDevice, saveDeviceId }),
    );

    expect(result).toBe("enabled");
    expect(registerDevice).toHaveBeenCalledWith({
      deviceLabel: "Ahmet'in iPhone'u",
      expoPushToken: "ExpoPushToken[test_token]",
      platform: "IOS",
    });
    expect(saveDeviceId).toHaveBeenCalledWith("device-1");
  });

  test("returns denied without requesting a token when permission is denied", async () => {
    const getExpoPushToken = vi.fn().mockResolvedValue("ExpoPushToken[unused]");
    const result = await enablePushNotifications(
      dependencies({
        getExpoPushToken,
        requestPermission: vi.fn().mockResolvedValue("denied"),
      }),
    );

    expect(result).toBe("denied");
    expect(getExpoPushToken).not.toHaveBeenCalled();
  });

  test("returns unavailable when the Expo project ID is absent", async () => {
    const result = await enablePushNotifications(
      dependencies({ projectId: null }),
    );

    expect(result).toBe("unavailable");
  });

  test("returns unavailable in Android Expo Go without prompting", async () => {
    const requestPermission = vi.fn().mockResolvedValue("granted");
    const result = await enablePushNotifications(
      dependencies({ isAndroidExpoGo: true, requestPermission }),
    );

    expect(result).toBe("unavailable");
    expect(requestPermission).not.toHaveBeenCalled();
  });

  test("returns failed when authenticated device registration cannot reach the API", async () => {
    const result = await enablePushNotifications(
      dependencies({
        registerDevice: vi
          .fn()
          .mockRejectedValue(new Error("network unavailable")),
      }),
    );

    expect(result).toBe("failed");
  });
});

describe("disablePushNotifications", () => {
  test("revokes the saved registration before clearing it during logout", async () => {
    const revokeDevice = vi.fn().mockResolvedValue(undefined);
    const clearDeviceId = vi.fn();

    await expect(
      disablePushNotifications({
        clearDeviceId,
        loadDeviceId: () => "device-1",
        revokeDevice,
      }),
    ).resolves.toBe("disabled");
    expect(revokeDevice).toHaveBeenCalledWith("device-1");
    expect(clearDeviceId).toHaveBeenCalledOnce();
  });

  test("keeps the saved registration when server revocation fails", async () => {
    const clearDeviceId = vi.fn();

    await expect(
      disablePushNotifications({
        clearDeviceId,
        loadDeviceId: () => "device-1",
        revokeDevice: vi.fn().mockRejectedValue(new Error("offline")),
      }),
    ).resolves.toBe("failed");
    expect(clearDeviceId).not.toHaveBeenCalled();
  });
});

describe("resolveNotificationTarget", () => {
  test.each([
    [{ target: "shift", shiftAssignmentId: "shift-1" }, "shifts"],
    [{ target: "leave", leaveRequestId: "leave-1" }, "requests"],
    [
      { target: "announcement", announcementId: "announcement-1" },
      "announcements",
    ],
    [{ target: "document", documentId: "document-1" }, "documents"],
  ] as const)("routes %o payloads to %s", (payload, expected) => {
    expect(resolveNotificationTarget(payload)).toBe(expected);
  });

  test("routes an unknown or malformed target back to the notification list", () => {
    expect(
      resolveNotificationTarget({ target: "payroll", secret: "hidden" }),
    ).toBe("notifications");
    expect(resolveNotificationTarget(null)).toBe("notifications");
  });

  test("preserves the announcement id for direct detail navigation", () => {
    expect(
      resolveNotificationDestination({
        target: "announcement",
        announcementId: "announcement-1",
      }),
    ).toEqual({ target: "announcements", announcementId: "announcement-1" });
  });

  test("routes existing production payloads that predate the target field", () => {
    expect(resolveNotificationTarget({ shiftAssignmentId: "shift-1" })).toBe(
      "shifts",
    );
    expect(resolveNotificationTarget({ leaveRequestId: "leave-1" })).toBe(
      "requests",
    );
  });
});
