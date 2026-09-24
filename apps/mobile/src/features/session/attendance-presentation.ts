export type AttendancePresentationState =
  "NOT_CHECKED_IN" | "WORKING" | "ON_BREAK";

export function getAttendancePresentation(
  state: AttendancePresentationState,
  isActive: boolean,
  options: { unscheduledConfirmation?: boolean } = {},
) {
  const label =
    state === "NOT_CHECKED_IN"
      ? "QR ile giriş yap"
      : state === "WORKING"
        ? "Mola başlat"
        : "Molayı bitir";

  return {
    primaryAction: { label, disabled: !isActive },
    notice: options.unscheduledConfirmation
      ? "Eşleşen vardiya yok. Giriş plansız çalışma olarak işaretlenecek."
      : null,
  };
}
