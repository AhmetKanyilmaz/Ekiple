import {
  employeeImportRowSchema,
  type EmployeeImportField,
  type EmployeeImportIssue,
  type EmployeeImportRow,
  type ParsedEmployeeImport,
} from "@workforce/contracts";

export const EMPLOYEE_IMPORT_HEADERS = [
  "employee_number",
  "full_name",
  "email",
  "job_title",
  "branch_name",
  "assignment_type",
  "assignment_start_date",
] as const satisfies readonly EmployeeImportField[];

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_DATA_ROWS = 500;

type CsvRecord = { rowNumber: number; values: string[] };

export function parseEmployeeImportCsv(
  bytes: Uint8Array,
): ParsedEmployeeImport {
  if (bytes.byteLength > MAX_FILE_BYTES) {
    return failed("FILE_TOO_LARGE", "CSV dosyası en fazla 2 MB olabilir.");
  }
  if (bytes.byteLength === 0) {
    return failed("EMPTY_FILE", "CSV dosyası boş olamaz.");
  }

  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return failed("INVALID_ENCODING", "Dosya geçerli UTF-8 olarak okunamadı.");
  }
  if (text.includes("\0") || text.includes("\uFFFD")) {
    return failed(
      "INVALID_ENCODING",
      "Dosya geçersiz metin karakterleri içeriyor.",
    );
  }
  if (text.startsWith("\uFEFF")) text = text.slice(1);

  const tokenized = tokenizeCsv(text);
  if (tokenized.issue) return { rows: [], issues: [tokenized.issue] };
  const records = tokenized.records.filter(
    (record) => !record.values.every((value) => value === ""),
  );
  if (records.length === 0) {
    return failed("EMPTY_FILE", "CSV dosyası başlık satırı içermiyor.");
  }

  if (!sameHeaders(records[0]!.values)) {
    return failed(
      "INVALID_HEADERS",
      `Başlıklar tam olarak şu sırada olmalıdır: ${EMPLOYEE_IMPORT_HEADERS.join(", ")}.`,
      1,
    );
  }

  const dataRecords = records.slice(1);
  if (dataRecords.length > MAX_DATA_ROWS) {
    return failed(
      "TOO_MANY_ROWS",
      "Bir dosyada en fazla 500 çalışan satırı olabilir.",
    );
  }

  const rows: EmployeeImportRow[] = [];
  const issues: EmployeeImportIssue[] = [];
  for (const record of dataRecords) {
    if (record.values.length !== EMPLOYEE_IMPORT_HEADERS.length) {
      issues.push({
        rowNumber: record.rowNumber,
        field: null,
        severity: "ERROR",
        code: "CSV_SYNTAX",
        message: `Satır ${EMPLOYEE_IMPORT_HEADERS.length} sütun içermelidir.`,
      });
      continue;
    }

    const values = record.values.map((value, index) =>
      neutralizeFormula(
        value,
        EMPLOYEE_IMPORT_HEADERS[index]!,
        record.rowNumber,
        issues,
      ),
    );
    const candidate = {
      rowNumber: record.rowNumber,
      employeeNumber: values[0],
      fullName: values[1],
      email: values[2] || null,
      jobTitle: values[3] || null,
      branchName: values[4],
      assignmentType: values[5]!.trim().toUpperCase(),
      assignmentStartDate: values[6]!.trim(),
    };
    const parsed = employeeImportRowSchema.safeParse(candidate);
    if (!parsed.success) {
      for (const problem of parsed.error.issues) {
        const field = contractPathToField(String(problem.path[0] ?? ""));
        issues.push({
          rowNumber: record.rowNumber,
          field,
          severity: "ERROR",
          code: "INVALID_FIELD",
          message: problem.message,
        });
      }
      continue;
    }
    rows.push(parsed.data);
  }

  addDuplicateIssues(rows, issues);
  return { rows, issues };
}

function tokenizeCsv(text: string): {
  records: CsvRecord[];
  issue: EmployeeImportIssue | null;
} {
  const records: CsvRecord[] = [];
  let values: string[] = [];
  let field = "";
  let line = 1;
  let recordLine = 1;
  let quoted = false;
  let quoteClosed = false;

  const pushRecord = () => {
    values.push(field);
    records.push({ rowNumber: recordLine, values });
    values = [];
    field = "";
    quoteClosed = false;
    recordLine = line + 1;
  };

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]!;
    if (quoted) {
      if (character === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
          quoteClosed = true;
        }
      } else {
        field += character;
        if (character === "\n") line += 1;
      }
      continue;
    }

    if (
      quoteClosed &&
      character !== "," &&
      character !== "\r" &&
      character !== "\n"
    ) {
      return syntaxFailure(
        line,
        "Kapanan tırnaktan sonra beklenmeyen karakter var.",
      );
    }
    if (character === '"') {
      if (field.length > 0)
        return syntaxFailure(line, "Tırnak alanın ortasında başlayamaz.");
      quoted = true;
    } else if (character === ",") {
      values.push(field);
      field = "";
      quoteClosed = false;
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      pushRecord();
      line += 1;
      recordLine = line;
    } else {
      field += character;
    }
  }

  if (quoted)
    return syntaxFailure(recordLine, "Alıntılanmış alan kapatılmamış.");
  if (field.length > 0 || values.length > 0) {
    values.push(field);
    records.push({ rowNumber: recordLine, values });
  }
  return { records, issue: null };
}

function syntaxFailure(rowNumber: number, message: string) {
  return {
    records: [],
    issue: {
      rowNumber,
      field: null,
      severity: "ERROR" as const,
      code: "CSV_SYNTAX" as const,
      message,
    },
  };
}

function sameHeaders(values: string[]) {
  return (
    values.length === EMPLOYEE_IMPORT_HEADERS.length &&
    values.every((value, index) => value === EMPLOYEE_IMPORT_HEADERS[index])
  );
}

function neutralizeFormula(
  value: string,
  field: EmployeeImportField,
  rowNumber: number,
  issues: EmployeeImportIssue[],
) {
  if (!/^[\t\r\n ]*[=+\-@]/.test(value)) return value;
  issues.push({
    rowNumber,
    field,
    severity: "WARNING",
    code: "FORMULA_NEUTRALIZED",
    message:
      "Hesap tablosu formülü olarak çalışabilecek değer güvenli hale getirildi.",
  });
  return `'${value}`;
}

function addDuplicateIssues(
  rows: EmployeeImportRow[],
  issues: EmployeeImportIssue[],
) {
  const employeeNumbers = new Map<string, number>();
  const emails = new Map<string, number>();
  for (const row of rows) {
    const numberKey = row.employeeNumber.toLocaleLowerCase("tr-TR");
    if (employeeNumbers.has(numberKey)) {
      issues.push({
        rowNumber: row.rowNumber,
        field: "employee_number",
        severity: "ERROR",
        code: "DUPLICATE_EMPLOYEE_NUMBER",
        message: `Çalışan numarası daha önce ${employeeNumbers.get(numberKey)}. satırda kullanıldı.`,
      });
    } else employeeNumbers.set(numberKey, row.rowNumber);

    if (!row.email) continue;
    const emailKey = row.email.toLowerCase();
    if (emails.has(emailKey)) {
      issues.push({
        rowNumber: row.rowNumber,
        field: "email",
        severity: "ERROR",
        code: "DUPLICATE_EMAIL",
        message: `E-posta daha önce ${emails.get(emailKey)}. satırda kullanıldı.`,
      });
    } else emails.set(emailKey, row.rowNumber);
  }
}

function contractPathToField(path: string): EmployeeImportField | null {
  const fields: Record<string, EmployeeImportField> = {
    employeeNumber: "employee_number",
    fullName: "full_name",
    email: "email",
    jobTitle: "job_title",
    branchName: "branch_name",
    assignmentType: "assignment_type",
    assignmentStartDate: "assignment_start_date",
  };
  return fields[path] ?? null;
}

function failed(
  code: EmployeeImportIssue["code"],
  message: string,
  rowNumber: number | null = null,
): ParsedEmployeeImport {
  return {
    rows: [],
    issues: [{ rowNumber, field: null, severity: "ERROR", code, message }],
  };
}
