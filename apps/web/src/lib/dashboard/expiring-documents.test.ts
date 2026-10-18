import { describe, expect, it } from "vitest";

import { ApiProblem } from "../api/problem";
import {
  formatExpiringDocuments,
  requireDocumentDashboardAccess,
  toIstanbulDate,
} from "./expiring-documents";

describe("expiring documents dashboard", () => {
  it("uses Istanbul's calendar date around UTC midnight", () => {
    expect(toIstanbulDate(new Date("2026-10-18T21:30:00.000Z"))).toBe(
      "2026-10-19",
    );
  });

  it("does not allow employee accounts to load management alerts", () => {
    expect(() => requireDocumentDashboardAccess("EMPLOYEE")).toThrow(
      ApiProblem,
    );
  });

  it("returns an empty dashboard list without synthetic rows", () => {
    expect(formatExpiringDocuments([], "2026-10-19")).toEqual([]);
  });

  it("keeps the default 30-day reminder in the due-soon presentation range", () => {
    expect(
      formatExpiringDocuments(
        [
          {
            id: "d",
            employee_id: "e",
            expires_on: "2026-11-18",
            version: 1,
            employees: null,
            document_types: null,
          },
        ],
        "2026-10-19",
      )[0]?.daysRemaining,
    ).toBe(30);
  });

  it("projects expiry metadata without the private storage path", () => {
    const documentWithPrivatePath = {
      id: "d1800000-0000-4000-8000-000000000001",
      employee_id: "d1500000-0000-4000-8000-000000000001",
      expires_on: "2026-10-20",
      version: 2,
      employees: { full_name: "Deniz Yılmaz" },
      document_types: { name: "Sertifika" },
      storage_path: "must-never-reach-the-dashboard",
    };
    const items = formatExpiringDocuments(
      [documentWithPrivatePath],
      "2026-10-19",
    );

    expect(items).toEqual([
      {
        daysRemaining: 1,
        documentId: "d1800000-0000-4000-8000-000000000001",
        documentTypeName: "Sertifika",
        employeeId: "d1500000-0000-4000-8000-000000000001",
        employeeName: "Deniz Yılmaz",
        expiresOn: "2026-10-20",
        status: "DUE_SOON",
        version: 2,
      },
    ]);
    expect(items[0]).not.toHaveProperty("storagePath");
  });
});
