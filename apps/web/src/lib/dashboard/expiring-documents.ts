import type { MembershipRole } from "@workforce/contracts";

import { ApiProblem } from "../api/problem";

export type ExpiringDocumentRow = {
  id: string;
  employee_id: string;
  expires_on: string;
  version: number;
  employees: { full_name: string } | null;
  document_types: { name: string } | null;
};

export type ExpiringDocumentItem = {
  daysRemaining: number;
  documentId: string;
  documentTypeName: string;
  employeeId: string;
  employeeName: string;
  expiresOn: string;
  status: "EXPIRED" | "DUE_SOON";
  version: number;
};

export function toIstanbulDate(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function requireDocumentDashboardAccess(role: MembershipRole): void {
  if (role === "EMPLOYEE") throw new ApiProblem("FORBIDDEN", 403);
}

export function formatExpiringDocuments(
  rows: readonly ExpiringDocumentRow[],
  today: string,
): ExpiringDocumentItem[] {
  return rows.map((row) => {
    const daysRemaining = dateDifference(today, row.expires_on);
    return {
      daysRemaining,
      documentId: row.id,
      documentTypeName: row.document_types?.name ?? "Belge",
      employeeId: row.employee_id,
      employeeName: row.employees?.full_name ?? "Çalışan",
      expiresOn: row.expires_on,
      status: daysRemaining < 0 ? "EXPIRED" : "DUE_SOON",
      version: row.version,
    };
  });
}

function dateDifference(from: string, to: string): number {
  const fromDate = new Date(`${from}T12:00:00Z`);
  const toDate = new Date(`${to}T12:00:00Z`);
  return Math.round((toDate.getTime() - fromDate.getTime()) / 86_400_000);
}
