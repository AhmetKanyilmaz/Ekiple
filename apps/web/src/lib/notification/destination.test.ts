import { describe, expect, it } from "vitest";

import { resolveWebNotificationDestination } from "./destination";

describe("resolveWebNotificationDestination", () => {
  it.each([
    [
      "SHIFT_REMINDER",
      { target: "shift", shiftAssignmentId: "shift-1" },
      "/dashboard/schedule",
    ],
    [
      "NO_SHOW",
      { target: "no-show", alertId: "alert-1", shiftAssignmentId: "shift-1" },
      "/dashboard/operations",
    ],
    [
      "CORRECTION_SUBMITTED",
      { correctionRequestId: "correction-1" },
      "/dashboard/corrections",
    ],
    ["LEAVE_SUBMITTED", { leaveRequestId: "leave-1" }, "/dashboard/leaves"],
    [
      "ANNOUNCEMENT",
      { target: "announcement", announcementId: "announcement-1" },
      "/dashboard/announcements",
    ],
    [
      "DOCUMENT_EXPIRING",
      { target: "document", documentId: "document-1" },
      "/dashboard/documents",
    ],
  ] as const)(
    "routes %s to its allowlisted destination",
    (type, payload, expected) => {
      expect(resolveWebNotificationDestination(type, payload)).toBe(expected);
    },
  );

  it("supports production correction and leave payloads that predate target fields", () => {
    expect(
      resolveWebNotificationDestination("CORRECTION_APPROVED", {
        correctionRequestId: "correction-1",
      }),
    ).toBe("/dashboard/corrections");
    expect(
      resolveWebNotificationDestination("LEAVE_APPROVED", {
        leaveRequestId: "leave-1",
      }),
    ).toBe("/dashboard/leaves");
  });

  it("rejects unknown, malformed, and attacker-controlled destinations", () => {
    expect(
      resolveWebNotificationDestination("SHIFT_REMINDER", {
        url: "https://attacker.example",
      }),
    ).toBeNull();
    expect(
      resolveWebNotificationDestination("ACCOUNT", {
        target: "payroll",
        url: "/dashboard/employees",
      }),
    ).toBeNull();
    expect(resolveWebNotificationDestination("NO_SHOW", null)).toBeNull();
    expect(
      resolveWebNotificationDestination("SHIFT_REMINDER", {
        target: "payroll",
        shiftAssignmentId: "shift-1",
      }),
    ).toBeNull();
    expect(
      resolveWebNotificationDestination("SHIFT_REMINDER", {
        target: "shift",
        shiftAssignmentId: "shift-1",
        url: "https://attacker.example",
      }),
    ).toBeNull();
    expect(
      resolveWebNotificationDestination("CORRECTION_SUBMITTED", {
        correctionRequestId: "correction-1",
        href: "/dashboard/payroll",
      }),
    ).toBeNull();
  });
});
