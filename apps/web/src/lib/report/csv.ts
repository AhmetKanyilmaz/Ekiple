import type { ReportRow } from "@workforce/contracts";

const headers = [
  "Tarih",
  "Çalışan No",
  "Çalışan",
  "Şube",
  "Sonuç",
  "İzin Türü",
  "Planlanan Başlangıç",
  "Planlanan Bitiş",
  "Giriş",
  "Çıkış",
  "Mola (dk)",
  "Net Çalışma (dk)",
  "Geç Kalma (dk)",
  "Erken Çıkış (dk)",
  "Plansız",
  "Şube Uyumsuzluğu",
  "Düzeltilmiş",
];

const outcomeLabels = {
  ATTENDED: "Katıldı",
  NO_SHOW: "Gelmedi",
  EXCUSED_ABSENCE: "Mazeretli devamsızlık",
  MISSING_CHECKOUT: "Eksik çıkış",
} as const;

const leaveTypeLabels = {
  ANNUAL: "Yıllık",
  SICK: "Hastalık",
  UNPAID: "Ücretsiz",
  EXCUSE: "Mazeret",
  OTHER: "Diğer",
} as const;

export function reportToCsv(rows: ReportRow[]) {
  const lines = [
    headers,
    ...rows.map((row) => [
      row.localDate,
      row.employeeNumber,
      row.employeeName,
      row.branchName,
      outcomeLabels[row.outcome],
      row.leaveType ? leaveTypeLabels[row.leaveType] : "",
      formatDate(row.plannedStartAt),
      formatDate(row.plannedEndAt),
      formatDate(row.checkInAt),
      formatDate(row.checkOutAt),
      secondsToMinutes(row.totalBreakSeconds),
      secondsToMinutes(row.netWorkSeconds),
      secondsToMinutes(row.lateBeyondToleranceSeconds),
      secondsToMinutes(row.earlyDepartureBeyondToleranceSeconds),
      yesNo(row.isUnscheduled),
      yesNo(row.branchMismatch),
      yesNo(row.hasCorrection),
    ]),
  ];
  return `\uFEFF${lines.map((line) => line.map(csvCell).join(";")).join("\r\n")}\r\n`;
}

function csvCell(value: string | number) {
  let text = String(value);
  if (/^[\t\r\n ]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
function formatDate(value: string | null) {
  return value
    ? new Date(value).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" })
    : "";
}
function secondsToMinutes(value: number | null) {
  return value === null ? "" : Math.round(value / 60);
}
function yesNo(value: boolean) {
  return value ? "Evet" : "Hayır";
}
