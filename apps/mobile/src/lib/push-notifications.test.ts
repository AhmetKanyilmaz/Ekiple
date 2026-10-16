import { describe, expect, test, vi } from "vitest";

import {
  enablePushNotifications,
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
    registerDevice: vi.fn().mockResolvedValue(undefined),
    requestPermission: vi.fn().mockResolvedValue("granted"),
    ...overrides,
  };
}

describe("enablePushNotifications", () => {
  test("registers a physical device after the user grants permission", async () => {
    const registerDevice = vi.fn().mockResolvedValue(undefined);
    const result = await enablePushNotifications(
      dependencies({ registerDevice }),
    );

    expect(result).toBe("enabled");
    expect(registerDevice).toHaveBeenCalledWith({
      deviceLabel: "Ahmet'in iPhone'u",
      expoPushToken: "ExpoPushToken[test_token]",
      platform: "IOS",
    });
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
});
