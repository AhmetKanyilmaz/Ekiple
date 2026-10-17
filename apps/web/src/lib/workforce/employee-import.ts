import {
  employeeImportPreviewSchema,
  type Database,
  type EmployeeImportCommitResult,
  type EmployeeImportIssue,
  type EmployeeImportPreview,
  type MembershipRole,
} from "@workforce/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";

import { ApiProblem } from "../api/problem";
import { parseEmployeeImportCsv } from "./employee-import-csv";

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const HASH_PATTERN = /^[a-f0-9]{64}$/;
const ACCEPTED_MIME_TYPES = new Set([
  "",
  "text/csv",
  "application/csv",
  "application/vnd.ms-excel",
  "text/plain",
]);

type ImportFile = Pick<File, "arrayBuffer" | "name" | "size" | "type">;

export function extractEmployeeImportFile(formData: FormData): File {
  const value = formData.get("file");
  if (!(value instanceof File)) {
    throw invalidUpload("FILE_REQUIRED");
  }
  validateFileMetadata(value);
  return value;
}

export async function parseEmployeeImportFormData(request: Request) {
  try {
    return await request.formData();
  } catch {
    throw invalidUpload("INVALID_MULTIPART");
  }
}

export async function previewEmployeeImport(
  supabase: SupabaseClient<Database>,
  file: ImportFile,
  role: MembershipRole,
): Promise<EmployeeImportPreview> {
  if (role !== "OWNER" && role !== "MANAGER") {
    throw new ApiProblem("FORBIDDEN", 403);
  }
  const { bytes, contentHash } = await readEmployeeImportFile(file);
  const parsed = parseEmployeeImportCsv(bytes);
  const issues = [...parsed.issues];

  if (parsed.rows.length > 0) {
    const [branchesResult, employeesResult, emailsResult] = await Promise.all([
      supabase.from("branches").select("id, name, is_active"),
      supabase.from("employees").select("employee_number"),
      supabase.from("employee_private_details").select("email"),
    ]);
    if (branchesResult.error || employeesResult.error || emailsResult.error) {
      throw new ApiProblem("INTERNAL_ERROR", 500);
    }

    const employeeNumbers = new Set(
      employeesResult.data.map((employee) =>
        normalize(employee.employee_number),
      ),
    );
    const emails = new Set(
      emailsResult.data.map((details) => details.email.trim().toLowerCase()),
    );

    for (const row of parsed.rows) {
      const matchingBranches = branchesResult.data.filter(
        (branch) => normalize(branch.name) === normalize(row.branchName),
      );
      if (matchingBranches.length === 0) {
        issues.push(
          rowIssue(
            row.rowNumber,
            "branch_name",
            role === "MANAGER" ? "BRANCH_FORBIDDEN" : "BRANCH_NOT_FOUND",
            role === "MANAGER"
              ? "Şube bulunamadı veya bu şube için yetkiniz yok."
              : "Şube bulunamadı.",
          ),
        );
      } else if (matchingBranches.length > 1) {
        issues.push(
          rowIssue(
            row.rowNumber,
            "branch_name",
            "BRANCH_AMBIGUOUS",
            "Şube adı birden fazla kayıtla eşleşiyor.",
          ),
        );
      } else if (!matchingBranches[0]!.is_active) {
        issues.push(
          rowIssue(
            row.rowNumber,
            "branch_name",
            "BRANCH_INACTIVE",
            "Pasif bir şubeye çalışan aktarılamaz.",
          ),
        );
      }

      if (employeeNumbers.has(normalize(row.employeeNumber))) {
        issues.push(
          rowIssue(
            row.rowNumber,
            "employee_number",
            "EMPLOYEE_NUMBER_EXISTS",
            "Çalışan numarası kuruluşta zaten kullanılıyor.",
          ),
        );
      }
      if (row.email && emails.has(row.email.toLowerCase())) {
        issues.push(
          rowIssue(
            row.rowNumber,
            "email",
            "EMAIL_EXISTS",
            "E-posta adresi kuruluşta zaten kullanılıyor.",
          ),
        );
      }
    }
  }

  const sourceRows = new Set(parsed.rows.map((row) => row.rowNumber));
  for (const issue of issues) {
    if (issue.rowNumber !== null && issue.rowNumber >= 2) {
      sourceRows.add(issue.rowNumber);
    }
  }
  const errorRows = new Set(
    issues
      .filter(
        (issue) =>
          issue.severity === "ERROR" &&
          issue.rowNumber !== null &&
          issue.rowNumber >= 2,
      )
      .map((issue) => issue.rowNumber),
  );
  const warningRows = new Set(
    issues
      .filter(
        (issue) =>
          issue.severity === "WARNING" &&
          issue.rowNumber !== null &&
          issue.rowNumber >= 2,
      )
      .map((issue) => issue.rowNumber),
  );
  const preview = {
    contentHash,
    rows: parsed.rows,
    issues,
    counts: {
      totalRows: sourceRows.size,
      validRows: sourceRows.size - errorRows.size,
      errorRows: errorRows.size,
      warningRows: warningRows.size,
    },
    canCommit:
      sourceRows.size > 0 &&
      !issues.some((issue) => issue.severity === "ERROR"),
  };

  const validated = employeeImportPreviewSchema.safeParse(preview);
  if (!validated.success) throw new ApiProblem("INTERNAL_ERROR", 500);
  return validated.data;
}

export async function commitEmployeeImport(
  supabase: SupabaseClient<Database>,
  file: ImportFile,
  role: MembershipRole,
  previewHash: string,
): Promise<EmployeeImportCommitResult> {
  if (role !== "OWNER" && role !== "MANAGER") {
    throw new ApiProblem("FORBIDDEN", 403);
  }
  if (!HASH_PATTERN.test(previewHash)) throw invalidUpload("INVALID_HASH");
  const { contentHash } = await readEmployeeImportFile(file);
  if (contentHash !== previewHash) {
    throw new ApiProblem("CONFLICT", 409, { reason: "FILE_CHANGED" });
  }

  const existing = await supabase
    .from("employee_import_batches")
    .select("id, imported_employees, imported_assignments")
    .eq("content_hash", contentHash)
    .maybeSingle();
  if (existing.error) throw new ApiProblem("INTERNAL_ERROR", 500);
  if (existing.data) {
    return {
      batchId: existing.data.id,
      importedEmployees: existing.data.imported_employees,
      importedAssignments: existing.data.imported_assignments,
      idempotent: true,
    };
  }

  const preview = await previewEmployeeImport(supabase, file, role);
  if (!preview.canCommit) {
    throw new ApiProblem("INVALID_REQUEST", 400, {
      reason: "PREVIEW_HAS_ERRORS",
      issues: preview.issues,
    });
  }

  const committed = await supabase.rpc("commit_employee_import", {
    p_content_hash: contentHash,
    p_rows: preview.rows,
  });
  if (committed.error) throw mapEmployeeImportDatabaseError(committed.error);
  if (!committed.data) throw new ApiProblem("INTERNAL_ERROR", 500);
  return {
    batchId: committed.data,
    importedEmployees: preview.rows.length,
    importedAssignments: preview.rows.length,
    idempotent: false,
  };
}

async function readEmployeeImportFile(file: ImportFile) {
  validateFileMetadata(file);
  const bytes = new Uint8Array(await file.arrayBuffer());
  return {
    bytes,
    contentHash: createHash("sha256").update(bytes).digest("hex"),
  };
}

function validateFileMetadata(
  file: Pick<ImportFile, "name" | "size" | "type">,
) {
  if (!file.name.toLocaleLowerCase("tr-TR").endsWith(".csv")) {
    throw invalidUpload("INVALID_FILE_NAME");
  }
  if (!ACCEPTED_MIME_TYPES.has(file.type.toLowerCase())) {
    throw invalidUpload("INVALID_FILE_TYPE");
  }
  if (file.size > MAX_FILE_BYTES) throw invalidUpload("FILE_TOO_LARGE");
}

function invalidUpload(reason: string) {
  return new ApiProblem("INVALID_REQUEST", 400, { reason });
}

function normalize(value: string) {
  return value.trim().toLocaleLowerCase("tr-TR");
}

function rowIssue(
  rowNumber: number,
  field: EmployeeImportIssue["field"],
  code: EmployeeImportIssue["code"],
  message: string,
): EmployeeImportIssue {
  return { rowNumber, field, code, message, severity: "ERROR" };
}

function mapEmployeeImportDatabaseError(error: {
  code?: string;
  message?: string;
}) {
  if (error.code === "23505") return new ApiProblem("CONFLICT", 409);
  if (error.code === "42501") return new ApiProblem("FORBIDDEN", 403);
  if (
    error.code === "P0001" ||
    error.code === "P0002" ||
    error.code === "22023" ||
    error.code === "23514"
  ) {
    return new ApiProblem("INVALID_REQUEST", 400);
  }
  return new ApiProblem("INTERNAL_ERROR", 500);
}
