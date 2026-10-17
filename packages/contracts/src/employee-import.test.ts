import { describe, expect, test } from "vitest";

import {
  employeeImportCommitResultSchema,
  employeeImportPreviewSchema,
  employeeImportRowSchema,
} from "./employee-import";

describe("employee import contracts", () => {
  test("normalizes optional values and validates a source row", () => {
    const row = employeeImportRowSchema.parse({
      rowNumber: 2,
      employeeNumber: " E-001 ",
      fullName: " Ayşe Yılmaz ",
      email: " AYSE@EXAMPLE.COM ",
      jobTitle: "   ",
      branchName: " Merkez ",
      assignmentType: "PRIMARY",
      assignmentStartDate: "2026-10-01",
    });

    expect(row).toMatchObject({
      employeeNumber: "E-001",
      fullName: "Ayşe Yılmaz",
      email: "ayse@example.com",
      jobTitle: null,
      branchName: "Merkez",
    });
  });

  test("rejects invalid assignment values and calendar dates", () => {
    const input = {
      rowNumber: 2,
      employeeNumber: "E-001",
      fullName: "Ayşe Yılmaz",
      email: null,
      jobTitle: null,
      branchName: "Merkez",
      assignmentType: "TEMPORARY",
      assignmentStartDate: "2026-02-30",
    };
    expect(employeeImportRowSchema.safeParse(input).success).toBe(false);
  });

  test("requires coherent preview counts and committed batch summary", () => {
    expect(
      employeeImportPreviewSchema.parse({
        contentHash: "a".repeat(64),
        rows: [],
        issues: [],
        counts: { totalRows: 0, validRows: 0, errorRows: 0, warningRows: 0 },
        canCommit: false,
      }).canCommit,
    ).toBe(false);

    expect(
      employeeImportCommitResultSchema.parse({
        batchId: "a8000000-0000-4000-8000-000000000001",
        importedEmployees: 2,
        importedAssignments: 2,
        idempotent: false,
      }).importedEmployees,
    ).toBe(2);
  });
});
