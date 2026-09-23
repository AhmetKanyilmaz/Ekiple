import type { TimesheetSummary } from "@workforce/contracts";

const headers = [
  "Çalışan No",
  "Çalışan",
  "Net Çalışma (saat)",
  "Mola (saat)",
  "Planlanan (saat)",
  "Çalışılan Gün",
  "Planlanan Gün",
  "Gelmediği Gün",
  "Yıllık İzin (gün)",
  "Hastalık İzni (gün)",
  "Ücretsiz İzin (gün)",
  "Mazeret İzni (gün)",
  "Diğer İzin (gün)",
  "Kalan Yıllık İzin (gün)",
  "Geç Kalma",
  "Eksik Çıkış",
];

export function timesheetToCsv(rows: TimesheetSummary[]) {
  const lines = [
    headers,
    ...rows.map((row) => [
      row.employeeNumber,
      row.employeeName,
      hours(row.workedSeconds),
      hours(row.breakSeconds),
      hours(row.scheduledSeconds),
      row.attendedDays,
      row.scheduledDays,
      row.noShowDays,
      row.leaveDays.annual,
      row.leaveDays.sick,
      row.leaveDays.unpaid,
      row.leaveDays.excuse,
      row.leaveDays.other,
      row.annualLeaveBalanceDays,
      row.lateCount,
      row.missingCheckoutCount,
    ]),
  ];
  return `\uFEFF${lines.map((line) => line.map(csvCell).join(";")).join("\r\n")}\r\n`;
}

function hours(seconds: number) {
  return Math.round((seconds / 3600) * 100) / 100;
}
function csvCell(value: string | number) {
  let text = String(value).replace(".", ",");
  if (/^[\t\r\n ]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
