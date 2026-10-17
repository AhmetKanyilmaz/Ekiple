import type { Database } from "@workforce/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";

import {
  commitEmployeeImport,
  extractEmployeeImportFile,
  previewEmployeeImport,
} from "./employee-import";

const header =
  "employee_number,full_name,email,job_title,branch_name,assignment_type,assignment_start_date";
const validCsv = `${header}\nE-1,Ayşe Yılmaz,,,Merkez,PRIMARY,2026-01-01\n`;

function csvFile(
  contents = validCsv,
  name = "calisanlar.csv",
  type = "text/csv",
) {
  return new File([contents], name, { type });
}

function queryResult(data: unknown) {
  return {
    select: vi.fn().mockResolvedValue({ data, error: null }),
  };
}

describe("employee import upload", () => {
  it("rejects a missing file with a stable safe API error", () => {
    const formData = new FormData();

    expect(() => extractEmployeeImportFile(formData)).toThrowError(
      expect.objectContaining({
        code: "INVALID_REQUEST",
        status: 400,
        details: { reason: "FILE_REQUIRED" },
      }),
    );
  });

  it.each([
    ["calisanlar.txt", "text/csv", "INVALID_FILE_NAME"],
    ["calisanlar.csv", "application/json", "INVALID_FILE_TYPE"],
  ])("rejects invalid file metadata", (name, type, reason) => {
    const formData = new FormData();
    formData.set("file", csvFile(validCsv, name, type));

    expect(() => extractEmployeeImportFile(formData)).toThrowError(
      expect.objectContaining({ details: { reason } }),
    );
  });

  it("rejects uploads larger than 2 MB before parsing", () => {
    const formData = new FormData();
    formData.set(
      "file",
      new File([new Uint8Array(2 * 1024 * 1024 + 1)], "buyuk.csv", {
        type: "text/csv",
      }),
    );

    expect(() => extractEmployeeImportFile(formData)).toThrowError(
      expect.objectContaining({
        details: { reason: "FILE_TOO_LARGE" },
      }),
    );
  });
});

describe("previewEmployeeImport", () => {
  it("returns a non-committable preview for an empty CSV without database lookups", async () => {
    const from = vi.fn();
    const client = {
      from,
      rpc: vi.fn(),
    } as unknown as SupabaseClient<Database>;

    const preview = await previewEmployeeImport(client, csvFile(""), "OWNER");

    expect(preview.canCommit).toBe(false);
    expect(preview.counts.totalRows).toBe(0);
    expect(preview.issues).toEqual([
      expect.objectContaining({ code: "EMPTY_FILE", severity: "ERROR" }),
    ]);
    expect(from).not.toHaveBeenCalled();
  });

  it("validates rows with read-only lookups and does not call the commit RPC", async () => {
    const rpc = vi.fn();
    const from = vi.fn((table: string) => {
      if (table === "branches")
        return queryResult([{ id: "b1", name: "Merkez", is_active: true }]);
      return queryResult([]);
    });
    const client = { from, rpc } as unknown as SupabaseClient<Database>;

    const preview = await previewEmployeeImport(client, csvFile(), "OWNER");

    expect(preview.canCommit).toBe(true);
    expect(preview.counts).toEqual({
      totalRows: 1,
      validRows: 1,
      errorRows: 0,
      warningRows: 0,
    });
    expect(from).toHaveBeenCalledTimes(3);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("returns row-numbered database duplicate and branch errors", async () => {
    const from = vi.fn((table: string) => {
      if (table === "branches") return queryResult([]);
      if (table === "employees")
        return queryResult([{ employee_number: "e-1" }]);
      return queryResult([{ email: "ayse@example.com" }]);
    });
    const client = {
      from,
      rpc: vi.fn(),
    } as unknown as SupabaseClient<Database>;
    const file = csvFile(
      `${header}\nE-1,Ayşe Yılmaz,AYSE@example.com,,Bilinmeyen,PRIMARY,2026-01-01\n`,
    );

    const preview = await previewEmployeeImport(client, file, "MANAGER");

    expect(preview.canCommit).toBe(false);
    expect(preview.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          rowNumber: 2,
          code: "EMPLOYEE_NUMBER_EXISTS",
        }),
        expect.objectContaining({ rowNumber: 2, code: "EMAIL_EXISTS" }),
        expect.objectContaining({ rowNumber: 2, code: "BRANCH_FORBIDDEN" }),
      ]),
    );
  });
});

describe("commitEmployeeImport", () => {
  it("rejects a file changed after preview before any database write", async () => {
    const client = {
      from: vi.fn(),
      rpc: vi.fn(),
    } as unknown as SupabaseClient<Database>;

    await expect(
      commitEmployeeImport(client, csvFile(), "OWNER", "0".repeat(64)),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      status: 409,
      details: { reason: "FILE_CHANGED" },
    });
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it("returns an existing batch for an idempotent retry without calling the RPC", async () => {
    const batches = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: {
          id: "10000000-0000-4000-8000-000000000001",
          imported_employees: 1,
          imported_assignments: 1,
        },
        error: null,
      }),
    };
    const lookup = vi.fn((table: string) => {
      if (table === "employee_import_batches") return batches;
      if (table === "branches")
        return queryResult([{ id: "b1", name: "Merkez", is_active: true }]);
      return queryResult([]);
    });
    const rpc = vi.fn();
    const client = { from: lookup, rpc } as unknown as SupabaseClient<Database>;
    const preview = await previewEmployeeImport(client, csvFile(), "OWNER");

    const result = await commitEmployeeImport(
      client,
      csvFile(),
      "OWNER",
      preview.contentHash,
    );

    expect(result).toEqual({
      batchId: "10000000-0000-4000-8000-000000000001",
      importedEmployees: 1,
      importedAssignments: 1,
      idempotent: true,
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("maps database validation failures without exposing database messages", async () => {
    const batches = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    };
    const lookup = vi.fn((table: string) => {
      if (table === "employee_import_batches") return batches;
      if (table === "branches")
        return queryResult([{ id: "b1", name: "Merkez", is_active: true }]);
      return queryResult([]);
    });
    const rpc = vi.fn().mockResolvedValue({
      data: null,
      error: { code: "23505", message: "secret database details" },
    });
    const client = { from: lookup, rpc } as unknown as SupabaseClient<Database>;
    const preview = await previewEmployeeImport(client, csvFile(), "OWNER");

    await expect(
      commitEmployeeImport(client, csvFile(), "OWNER", preview.contentHash),
    ).rejects.toMatchObject({ code: "CONFLICT", status: 409 });
  });

  it("commits only server-parsed rows without client tenant identifiers", async () => {
    const batches = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    };
    const lookup = vi.fn((table: string) => {
      if (table === "employee_import_batches") return batches;
      if (table === "branches")
        return queryResult([{ id: "b1", name: "Merkez", is_active: true }]);
      return queryResult([]);
    });
    const rpc = vi.fn().mockResolvedValue({
      data: "10000000-0000-4000-8000-000000000002",
      error: null,
    });
    const client = { from: lookup, rpc } as unknown as SupabaseClient<Database>;
    const preview = await previewEmployeeImport(client, csvFile(), "OWNER");

    const result = await commitEmployeeImport(
      client,
      csvFile(),
      "OWNER",
      preview.contentHash,
    );

    expect(result).toMatchObject({
      importedEmployees: 1,
      importedAssignments: 1,
      idempotent: false,
    });
    expect(rpc).toHaveBeenCalledWith("commit_employee_import", {
      p_content_hash: preview.contentHash,
      p_rows: [
        expect.objectContaining({
          rowNumber: 2,
          employeeNumber: "E-1",
          branchName: "Merkez",
        }),
      ],
    });
    expect(rpc.mock.calls[0]?.[1]).not.toHaveProperty("organizationId");
  });
});
