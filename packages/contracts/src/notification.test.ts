import { describe, expect, it } from "vitest";

import {
  expoPushTokenSchema,
  notificationTypeSchema,
  registerPushDeviceSchema,
} from "./notification";

describe("notificationTypeSchema", () => {
  it.each(["SHIFT_REMINDER", "NO_SHOW", "ANNOUNCEMENT", "DOCUMENT_EXPIRING"])(
    "accepts the %s operational notification type",
    (notificationType) => {
      expect(notificationTypeSchema.parse(notificationType)).toBe(
        notificationType,
      );
    },
  );

  it("rejects an unknown provider-specific notification type", () => {
    expect(notificationTypeSchema.safeParse("EXPO_RECEIPT").success).toBe(
      false,
    );
  });
});

describe("push device contracts", () => {
  it.each(["ExponentPushToken[abc_DEF-123]", "ExpoPushToken[abc_DEF-123]"])(
    "accepts the Expo token format %s",
    (token) => {
      expect(expoPushTokenSchema.parse(token)).toBe(token);
    },
  );

  it.each([
    "abc_DEF-123",
    "ExponentPushToken[]",
    "ExponentPushToken[space is invalid]",
  ])("rejects malformed token %s", (token) => {
    expect(expoPushTokenSchema.safeParse(token).success).toBe(false);
  });

  it("normalizes an optional device label", () => {
    expect(
      registerPushDeviceSchema.parse({
        expoPushToken: "ExpoPushToken[abc_DEF-123]",
        platform: "IOS",
        deviceLabel: "  Ahmet iPhone  ",
      }),
    ).toEqual({
      expoPushToken: "ExpoPushToken[abc_DEF-123]",
      platform: "IOS",
      deviceLabel: "Ahmet iPhone",
    });
  });
});
