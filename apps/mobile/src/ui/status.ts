export type StatusTone = "neutral" | "success" | "warning" | "danger";

export function toneForStatus(status: string): StatusTone {
  if (["APPROVED", "WORKING", "CHECKED_OUT"].includes(status)) return "success";
  if (["PENDING", "ON_BREAK", "UNSCHEDULED"].includes(status)) return "warning";
  if (["REJECTED", "CANCELLED", "MISSING_CHECKOUT"].includes(status)) {
    return "danger";
  }
  return "neutral";
}
