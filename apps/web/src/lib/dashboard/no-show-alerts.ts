export type NoShowAlertRow = {
  id: string;
  branch_id: string;
  employee_id: string;
  shift_assignment_id: string;
};

export type NoShowAlertItem = {
  id: string;
  branchName: string;
  delayMinutes: number;
  employeeName: string;
  plannedStartAt: string | null;
  plannedTime: string;
  shiftAssignmentId: string;
};

export function formatNoShowAlerts(
  alerts: readonly NoShowAlertRow[],
  employeeNames: ReadonlyMap<string, string>,
  branchNames: ReadonlyMap<string, string>,
  plannedStarts: ReadonlyMap<string, string>,
  now: Date,
): NoShowAlertItem[] {
  return alerts.map((alert) => {
    const plannedStartAt = plannedStarts.get(alert.shift_assignment_id) ?? null;
    const plannedAt = plannedStartAt ? new Date(plannedStartAt) : null;
    const hasValidPlannedAt = plannedAt && !Number.isNaN(plannedAt.getTime());
    return {
      id: alert.id,
      branchName: branchNames.get(alert.branch_id) ?? "Yetkili şube",
      delayMinutes: hasValidPlannedAt
        ? Math.max(
            0,
            Math.floor((now.getTime() - plannedAt.getTime()) / 60_000),
          )
        : 0,
      employeeName: employeeNames.get(alert.employee_id) ?? "Çalışan",
      plannedStartAt,
      plannedTime: hasValidPlannedAt
        ? new Intl.DateTimeFormat("tr-TR", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
            timeZone: "Europe/Istanbul",
          }).format(plannedAt)
        : "--:--",
      shiftAssignmentId: alert.shift_assignment_id,
    };
  });
}
