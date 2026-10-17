import { describe, expect, it } from "vitest";

import {
  createDocumentTypeSchema,
  documentFileMetadataSchema,
  documentIdSchema,
  employeeDocumentSchema,
  employeeIdDocumentParamsSchema,
  validateEmployeeDocumentDates,
} from "./employee-document";

const uuid = "a1000000-0000-4000-8000-000000000001";

describe("employee document contracts", () => {
  it("normalizes meaningful document type names and unique reminder days", () => {
    expect(
      createDocumentTypeSchema.parse({
        name: "  İş güvenliği sertifikası  ",
        requiresExpiry: true,
        reminderDays: [30, 7, 1],
      }),
    ).toEqual({
      name: "İş güvenliği sertifikası",
      requiresExpiry: true,
      reminderDays: [30, 7, 1],
    });
    expect(
      createDocumentTypeSchema.safeParse({
        name: "A",
        requiresExpiry: false,
        reminderDays: [7, 7],
      }).success,
    ).toBe(false);
    expect(
      createDocumentTypeSchema.safeParse({
        name: "Kimlik",
        requiresExpiry: false,
        reminderDays: [0, 366],
      }).success,
    ).toBe(false);
  });

  it("requires expiry by type and rejects expiry before issue date", () => {
    expect(
      validateEmployeeDocumentDates({
        issuedOn: "2026-10-10",
        expiresOn: null,
        requiresExpiry: true,
      }).success,
    ).toBe(false);
    expect(
      validateEmployeeDocumentDates({
        issuedOn: "2026-10-10",
        expiresOn: "2026-10-09",
        requiresExpiry: false,
      }).success,
    ).toBe(false);
    expect(
      validateEmployeeDocumentDates({
        issuedOn: "2026-10-10",
        expiresOn: "2027-10-10",
        requiresExpiry: true,
      }).success,
    ).toBe(true);
  });

  it("accepts only supported MIME types and files up to five megabytes", () => {
    const base = { displayName: "Sertifika.pdf", sizeBytes: 5 * 1024 * 1024 };
    for (const mimeType of ["application/pdf", "image/jpeg", "image/png"]) {
      expect(
        documentFileMetadataSchema.safeParse({ ...base, mimeType }).success,
      ).toBe(true);
    }
    expect(
      documentFileMetadataSchema.safeParse({
        ...base,
        mimeType: "image/gif",
      }).success,
    ).toBe(false);
    expect(
      documentFileMetadataSchema.safeParse({
        ...base,
        sizeBytes: 5 * 1024 * 1024 + 1,
        mimeType: "application/pdf",
      }).success,
    ).toBe(false);
  });

  it("requires UUID route parameters", () => {
    expect(documentIdSchema.safeParse(uuid).success).toBe(true);
    expect(documentIdSchema.safeParse("document-1").success).toBe(false);
    expect(
      employeeIdDocumentParamsSchema.safeParse({ employeeId: uuid }).success,
    ).toBe(true);
    expect(
      employeeIdDocumentParamsSchema.safeParse({ employeeId: "employee-1" })
        .success,
    ).toBe(false);
  });

  it("strips the private storage path from public document projections", () => {
    const projected = employeeDocumentSchema.parse({
      id: uuid,
      employeeId: "a1000000-0000-4000-8000-000000000002",
      documentTypeId: "a1000000-0000-4000-8000-000000000003",
      documentTypeName: "Sertifika",
      displayName: "Sertifika.pdf",
      mimeType: "application/pdf",
      sizeBytes: 1024,
      issuedOn: null,
      expiresOn: null,
      status: "CURRENT",
      version: 1,
      createdAt: "2026-10-17T12:00:00.000Z",
      storagePath: "tenant/employee/document/version",
    });

    expect(projected).not.toHaveProperty("storagePath");
  });
});
