import { describe, expect, it } from "vitest";

import { notificationTypeSchema } from "./notification";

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
