import { describe, expect, test } from "vitest";

import {
  EMPLOYEE_IMPORT_HEADERS,
  parseEmployeeImportCsv,
} from "./employee-import-csv";

const header = EMPLOYEE_IMPORT_HEADERS.join(",");
const encode = (value: string) => new TextEncoder().encode(value);

describe("parseEmployeeImportCsv", () => {
  test("parses BOM, Turkish text, CRLF, quoted commas, and escaped quotes", () => {
    const parsed = parseEmployeeImportCsv(
      encode(
        `\uFEFF${header}\r\nE-001,"Ayşe, Yılmaz",AYSE@EXAMPLE.COM,"Kıdemli ""Usta""",Merkez,primary,2026-10-01\r\n`,
      ),
    );

    expect(parsed.issues).toEqual([]);
    expect(parsed.rows).toEqual([
      {
        rowNumber: 2,
        employeeNumber: "E-001",
        fullName: "Ayşe, Yılmaz",
        email: "ayse@example.com",
        jobTitle: 'Kıdemli "Usta"',
        branchName: "Merkez",
        assignmentType: "PRIMARY",
        assignmentStartDate: "2026-10-01",
      },
    ]);
  });

  test("maps blank optional e-mail and job title to null", () => {
    const parsed = parseEmployeeImportCsv(
      encode(`${header}\nE-002,Mehmet Kaya,,,Merkez,SUPPORT,2026-10-02\n`),
    );
    expect(parsed.rows[0]).toMatchObject({ email: null, jobTitle: null });
  });

  test.each([
    ["missing", EMPLOYEE_IMPORT_HEADERS.slice(0, -1).join(",")],
    ["extra", `${header},unexpected`],
  ])("rejects %s headers before parsing rows", (_name, invalidHeader) => {
    const parsed = parseEmployeeImportCsv(
      encode(`${invalidHeader}\nE-001,Ayşe,,,,PRIMARY,2026-10-01\n`),
    );
    expect(parsed.rows).toEqual([]);
    expect(parsed.issues).toContainEqual(
      expect.objectContaining({ code: "INVALID_HEADERS", severity: "ERROR" }),
    );
  });

  test("reports invalid field values with their source row", () => {
    const parsed = parseEmployeeImportCsv(
      encode(`${header}\nE-001,A,,Usta,Merkez,TEMP,2026-02-30\n`),
    );
    expect(parsed.rows).toEqual([]);
    expect(parsed.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ rowNumber: 2, field: "full_name" }),
        expect.objectContaining({ rowNumber: 2, field: "assignment_type" }),
        expect.objectContaining({
          rowNumber: 2,
          field: "assignment_start_date",
        }),
      ]),
    );
  });

  test("rejects more than 500 data rows", () => {
    const rows = Array.from(
      { length: 501 },
      (_, index) => `E-${index},Çalışan ${index},,,Merkez,PRIMARY,2026-10-01`,
    );
    const parsed = parseEmployeeImportCsv(
      encode(`${header}\n${rows.join("\n")}`),
    );
    expect(parsed.issues).toContainEqual(
      expect.objectContaining({ code: "TOO_MANY_ROWS", severity: "ERROR" }),
    );
  });

  test("rejects files larger than 2 MiB", () => {
    const parsed = parseEmployeeImportCsv(new Uint8Array(2 * 1024 * 1024 + 1));
    expect(parsed.issues).toContainEqual(
      expect.objectContaining({ code: "FILE_TOO_LARGE", severity: "ERROR" }),
    );
  });

  test("rejects NUL and malformed UTF-8 bytes", () => {
    expect(parseEmployeeImportCsv(encode(`${header}\nE\0-1`)).issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "INVALID_ENCODING" }),
      ]),
    );
    expect(parseEmployeeImportCsv(new Uint8Array([0xc3, 0x28])).issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "INVALID_ENCODING" }),
      ]),
    );
  });

  test("flags duplicate employee numbers and e-mails case-insensitively", () => {
    const parsed = parseEmployeeImportCsv(
      encode(
        `${header}\nE-001,Ayşe,ayse@example.com,,Merkez,PRIMARY,2026-10-01\ne-001,Ayşe 2,AYSE@example.com,,Merkez,SUPPORT,2026-10-02`,
      ),
    );
    expect(parsed.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          rowNumber: 3,
          code: "DUPLICATE_EMPLOYEE_NUMBER",
        }),
        expect.objectContaining({ rowNumber: 3, code: "DUPLICATE_EMAIL" }),
      ]),
    );
  });

  test("neutralizes formula-prefixed cells without changing ordinary text", () => {
    const parsed = parseEmployeeImportCsv(
      encode(
        `${header}\n=1,"  +Ayşe",,Kasiyer @ gece,-Şube,PRIMARY,2026-10-01\nE-2,Ali,,,Merkez,SUPPORT,2026-10-02`,
      ),
    );
    expect(parsed.rows[0]).toMatchObject({
      employeeNumber: "'=1",
      fullName: "'  +Ayşe",
      jobTitle: "Kasiyer @ gece",
      branchName: "'-Şube",
    });
    expect(parsed.rows[1]?.fullName).toBe("Ali");
    expect(
      parsed.issues.filter((issue) => issue.code === "FORMULA_NEUTRALIZED"),
    ).toHaveLength(3);
  });

  test("reports malformed CSV quoting instead of guessing", () => {
    const parsed = parseEmployeeImportCsv(
      encode(`${header}\nE-1,"Ayşe,Merkez,PRIMARY,2026-10-01`),
    );
    expect(parsed.issues).toContainEqual(
      expect.objectContaining({ code: "CSV_SYNTAX", severity: "ERROR" }),
    );
  });
});
