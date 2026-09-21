import { describe, expect, it } from "vitest";

import {
  createBranchSchema,
  createEmployeeAssignmentSchema,
  createEmployeeSchema,
  updateBranchSchema,
} from "./workforce";

describe("branch contracts", () => {
  it("normalizes optional empty text fields", () => {
    expect(
      createBranchSchema.parse({
        name: "  Merkez Şube  ",
        address: " ",
        description: null,
      }),
    ).toEqual({
      name: "Merkez Şube",
      address: null,
      description: null,
    });
  });

  it("rejects client-supplied tenant scope", () => {
    expect(
      createBranchSchema.safeParse({
        name: "Merkez Şube",
        organizationId: "00000000-0000-4000-8000-000000000001",
      }).success,
    ).toBe(false);
  });

  it("rejects empty updates", () => {
    expect(updateBranchSchema.safeParse({}).success).toBe(false);
  });
});

describe("employee contracts", () => {
  it("rejects malformed employment dates", () => {
    expect(
      createEmployeeSchema.safeParse({
        primaryBranchId: "00000000-0000-4000-8000-000000000001",
        fullName: "Ayşe Çalışan",
        employeeNumber: "EMP-1",
        email: "ayse@example.com",
        employmentStartDate: "tomorrow",
      }).success,
    ).toBe(false);
  });

  it("rejects assignment end dates before start", () => {
    expect(
      createEmployeeAssignmentSchema.safeParse({
        branchId: "00000000-0000-4000-8000-000000000001",
        type: "SUPPORT",
        startDate: "2026-09-10",
        endDate: "2026-09-09",
      }).success,
    ).toBe(false);
  });
});
