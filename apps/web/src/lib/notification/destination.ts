import type { Notification } from "@workforce/contracts";

type NotificationType = Notification["notificationType"];

const correctionTypes = new Set<NotificationType>([
  "CORRECTION_SUBMITTED",
  "CORRECTION_APPROVED",
  "CORRECTION_REJECTED",
]);

const leaveTypes = new Set<NotificationType>([
  "LEAVE_SUBMITTED",
  "LEAVE_APPROVED",
  "LEAVE_REJECTED",
  "LEAVE_CANCELLED",
]);

export function resolveWebNotificationDestination(
  type: NotificationType,
  payload: unknown,
): string | null {
  if (!payload || typeof payload !== "object") return null;
  const value = payload as Record<string, unknown>;
  if (hasDestinationOverride(value)) return null;

  if (
    type === "SHIFT_REMINDER" &&
    hasAllowedTarget(value, "shift") &&
    hasString(value, "shiftAssignmentId")
  ) {
    return "/dashboard/schedule";
  }
  if (
    type === "NO_SHOW" &&
    hasAllowedTarget(value, "no-show") &&
    hasString(value, "alertId") &&
    hasString(value, "shiftAssignmentId")
  ) {
    return "/dashboard/operations";
  }
  if (
    correctionTypes.has(type) &&
    hasAllowedTarget(value, "correction") &&
    hasString(value, "correctionRequestId")
  ) {
    return "/dashboard/corrections";
  }
  if (
    leaveTypes.has(type) &&
    hasAllowedTarget(value, "leave") &&
    hasString(value, "leaveRequestId")
  ) {
    return "/dashboard/leaves";
  }
  if (
    type === "ANNOUNCEMENT" &&
    value.target === "announcement" &&
    hasString(value, "announcementId")
  ) {
    return "/dashboard/announcements";
  }
  if (
    type === "DOCUMENT_EXPIRING" &&
    value.target === "document" &&
    hasString(value, "documentId")
  ) {
    return "/dashboard/documents";
  }
  return null;
}

function hasString(value: Record<string, unknown>, key: string) {
  return typeof value[key] === "string" && value[key].trim().length > 0;
}

function hasAllowedTarget(value: Record<string, unknown>, expected: string) {
  return value.target === undefined || value.target === expected;
}

function hasDestinationOverride(value: Record<string, unknown>) {
  return ["url", "href", "path", "destination"].some((key) => key in value);
}
