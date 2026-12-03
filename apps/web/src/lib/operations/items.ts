export const operationCategories = [
  "NO_SHOW",
  "MISSING_CHECKOUT",
  "UNSCHEDULED",
  "BRANCH_MISMATCH",
  "PENDING_CORRECTION",
  "PENDING_LEAVE",
] as const;

export type OperationCategory = (typeof operationCategories)[number];
export type OperationSeverity = "critical" | "warning" | "info";

export type OperationItem = {
  id: string;
  category: OperationCategory;
  severity: OperationSeverity;
  employeeId: string;
  employeeName: string;
  branchId: string;
  branchName: string;
  occurredAt: string;
  title: string;
  detail: string;
  href: string;
};

type NoShowAlertSource = {
  id: string;
  employeeId: string;
  branchId: string;
  shiftAssignmentId: string;
  detectedAt: string;
  plannedStartAt: string | null;
};

type AttendanceSessionSource = {
  id: string;
  employeeId: string;
  branchId: string;
  checkInAt: string;
  updatedAt: string;
  potentialMissingCheckout: boolean;
  isUnscheduled: boolean;
  shiftBranchMismatch: boolean;
  checkoutBranchMismatch: boolean;
};

type PendingCorrectionSource = {
  id: string;
  employeeId: string;
  employeeName: string;
  branchId: string;
  branchName: string;
  createdAt: string;
  requestType: string;
};

type PendingLeaveSource = {
  id: string;
  employeeId: string;
  employeeName: string;
  branchId: string;
  branchName: string;
  createdAt: string;
  leaveType: string;
};

export type BuildOperationItemsInput = {
  noShowAlerts: readonly NoShowAlertSource[];
  attendanceSessions: readonly AttendanceSessionSource[];
  correctionRequests: readonly PendingCorrectionSource[];
  leaveRequests: readonly PendingLeaveSource[];
  employeeNames: ReadonlyMap<string, string>;
  branchNames: ReadonlyMap<string, string>;
};

export type OperationFilters = {
  category: OperationCategory | "ALL";
  severity: OperationSeverity | "ALL";
  branchId: string | "ALL";
};

const severityOrder: Record<OperationSeverity, number> = {
  critical: 0,
  warning: 1,
  info: 2,
};

export function buildOperationItems(
  input: BuildOperationItemsInput,
): OperationItem[] {
  const items: OperationItem[] = [];

  for (const alert of input.noShowAlerts) {
    items.push({
      id: `NO_SHOW:${alert.id}`,
      category: "NO_SHOW",
      severity: "critical",
      employeeId: alert.employeeId,
      employeeName: employeeName(input.employeeNames, alert.employeeId),
      branchId: alert.branchId,
      branchName: branchName(input.branchNames, alert.branchId),
      occurredAt: alert.plannedStartAt ?? alert.detectedAt,
      title: "Giriş bekleniyor",
      detail: "Planlanan vardiya başlangıcı geçti ancak giriş kaydı oluşmadı.",
      href: "/dashboard/schedule",
    });
  }

  for (const session of input.attendanceSessions) {
    const common = {
      employeeId: session.employeeId,
      employeeName: employeeName(input.employeeNames, session.employeeId),
      branchId: session.branchId,
      branchName: branchName(input.branchNames, session.branchId),
    };
    if (session.potentialMissingCheckout) {
      const localDate = istanbulLocalDate(session.checkInAt);
      items.push({
        ...common,
        id: `MISSING_CHECKOUT:${session.id}`,
        category: "MISSING_CHECKOUT",
        severity: "warning",
        occurredAt: session.updatedAt,
        title: "Eksik çıkış",
        detail: "Açık devam kaydının çıkış işlemi kontrol edilmeli.",
        href: `/dashboard/reports?from=${localDate}&to=${localDate}&employeeId=${encodeURIComponent(session.employeeId)}&outcome=MISSING_CHECKOUT`,
      });
    }
    if (session.isUnscheduled) {
      items.push({
        ...common,
        id: `UNSCHEDULED:${session.id}`,
        category: "UNSCHEDULED",
        severity: "warning",
        occurredAt: session.checkInAt,
        title: "Plansız giriş",
        detail: "Çalışan planlanmış bir vardiya olmadan giriş yaptı.",
        href: "/dashboard/reports?outcome=UNSCHEDULED",
      });
    }
    if (session.shiftBranchMismatch || session.checkoutBranchMismatch) {
      items.push({
        ...common,
        id: `BRANCH_MISMATCH:${session.id}`,
        category: "BRANCH_MISMATCH",
        severity: "warning",
        occurredAt: session.checkInAt,
        title: "Şube uyuşmazlığı",
        detail: "Devam kaydı ile planlanan veya çıkış yapılan şube uyuşmuyor.",
        href: "/dashboard/reports?outcome=BRANCH_MISMATCH",
      });
    }
  }

  for (const request of input.correctionRequests) {
    items.push({
      id: `PENDING_CORRECTION:${request.id}`,
      category: "PENDING_CORRECTION",
      severity: "info",
      employeeId: request.employeeId,
      employeeName: request.employeeName || "Çalışan",
      branchId: request.branchId,
      branchName: request.branchName || "Yetkili şube",
      occurredAt: request.createdAt,
      title: "Düzeltme talebi",
      detail: correctionDetail(request.requestType),
      href: "/dashboard/corrections",
    });
  }

  for (const request of input.leaveRequests) {
    items.push({
      id: `PENDING_LEAVE:${request.id}`,
      category: "PENDING_LEAVE",
      severity: "info",
      employeeId: request.employeeId,
      employeeName: request.employeeName || "Çalışan",
      branchId: request.branchId,
      branchName: request.branchName || "Yetkili şube",
      occurredAt: request.createdAt,
      title: "İzin talebi",
      detail: `${leaveTypeLabel(request.leaveType)} inceleme bekliyor.`,
      href: "/dashboard/leaves",
    });
  }

  return items;
}

export function sortOperationItems(
  items: readonly OperationItem[],
): OperationItem[] {
  return [...items].sort((left, right) => {
    const severity =
      severityOrder[left.severity] - severityOrder[right.severity];
    if (severity) return severity;

    const leftTime = validTime(left.occurredAt);
    const rightTime = validTime(right.occurredAt);
    if (leftTime === null && rightTime !== null) return 1;
    if (leftTime !== null && rightTime === null) return -1;
    if (leftTime !== null && rightTime !== null && leftTime !== rightTime) {
      return leftTime - rightTime;
    }
    return left.id.localeCompare(right.id, "tr");
  });
}

export function filterOperationItems(
  items: readonly OperationItem[],
  filters: OperationFilters,
): OperationItem[] {
  return items.filter(
    (item) =>
      (filters.category === "ALL" || item.category === filters.category) &&
      (filters.severity === "ALL" || item.severity === filters.severity) &&
      (filters.branchId === "ALL" || item.branchId === filters.branchId),
  );
}

export function summarizeOperationItems(items: readonly OperationItem[]) {
  const byCategory = Object.fromEntries(
    operationCategories.map((category) => [category, 0]),
  ) as Record<OperationCategory, number>;
  const bySeverity: Record<OperationSeverity, number> = {
    critical: 0,
    warning: 0,
    info: 0,
  };
  for (const item of items) {
    byCategory[item.category] += 1;
    bySeverity[item.severity] += 1;
  }
  return { total: items.length, byCategory, bySeverity };
}

function employeeName(names: ReadonlyMap<string, string>, id: string) {
  return names.get(id) ?? "Çalışan";
}

function branchName(names: ReadonlyMap<string, string>, id: string) {
  return names.get(id) ?? "Yetkili şube";
}

function validTime(value: string) {
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? null : time;
}

function istanbulLocalDate(value: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}

function correctionDetail(requestType: string) {
  if (requestType === "MISSING_CHECKOUT")
    return "Eksik çıkış düzeltmesi bekliyor.";
  if (requestType === "ABSENCE_EXCUSE")
    return "Devamsızlık mazereti inceleme bekliyor.";
  return "Çalışma saati düzeltmesi inceleme bekliyor.";
}

function leaveTypeLabel(leaveType: string) {
  const labels: Record<string, string> = {
    ANNUAL: "Yıllık izin",
    EXCUSE: "Mazeret izni",
    OTHER: "Diğer izin",
    SICK: "Hastalık izni",
    UNPAID: "Ücretsiz izin",
  };
  return labels[leaveType] ?? "İzin talebi";
}
