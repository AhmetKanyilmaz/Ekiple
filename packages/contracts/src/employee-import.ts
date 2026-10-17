import { z } from "zod";

const nullableImportText = (maximum: number) =>
  z
    .union([z.string(), z.null()])
    .transform((value) => value?.trim() || null)
    .pipe(z.string().max(maximum).nullable());

const nullableImportEmail = z
  .union([z.string(), z.null()])
  .transform((value) => value?.trim().toLowerCase() || null)
  .pipe(z.string().email().max(320).nullable());

export const employeeImportFieldSchema = z.enum([
  "employee_number",
  "full_name",
  "email",
  "job_title",
  "branch_name",
  "assignment_type",
  "assignment_start_date",
]);

export const employeeImportRowSchema = z
  .object({
    rowNumber: z.number().int().min(2),
    employeeNumber: z.string().trim().min(1).max(50),
    fullName: z.string().trim().min(2).max(160),
    email: nullableImportEmail,
    jobTitle: nullableImportText(120),
    branchName: z.string().trim().min(2).max(120),
    assignmentType: z.enum(["PRIMARY", "SUPPORT"]),
    assignmentStartDate: z.iso.date(),
  })
  .strict();

export const employeeImportIssueCodeSchema = z.enum([
  "EMPTY_FILE",
  "FILE_TOO_LARGE",
  "INVALID_ENCODING",
  "INVALID_HEADERS",
  "CSV_SYNTAX",
  "TOO_MANY_ROWS",
  "INVALID_FIELD",
  "DUPLICATE_EMPLOYEE_NUMBER",
  "DUPLICATE_EMAIL",
  "FORMULA_NEUTRALIZED",
  "BRANCH_NOT_FOUND",
  "BRANCH_INACTIVE",
  "BRANCH_AMBIGUOUS",
  "BRANCH_FORBIDDEN",
  "EMPLOYEE_NUMBER_EXISTS",
  "EMAIL_EXISTS",
]);

export const employeeImportIssueSchema = z
  .object({
    rowNumber: z.number().int().min(1).nullable(),
    field: employeeImportFieldSchema.nullable(),
    severity: z.enum(["ERROR", "WARNING"]),
    code: employeeImportIssueCodeSchema,
    message: z.string().min(1).max(500),
  })
  .strict();

export const employeeImportCountsSchema = z
  .object({
    totalRows: z.number().int().nonnegative(),
    validRows: z.number().int().nonnegative(),
    errorRows: z.number().int().nonnegative(),
    warningRows: z.number().int().nonnegative(),
  })
  .strict()
  .refine(
    (counts) => counts.validRows + counts.errorRows === counts.totalRows,
    {
      message: "validRows and errorRows must equal totalRows",
    },
  );

export const employeeImportPreviewSchema = z
  .object({
    contentHash: z.string().regex(/^[a-f0-9]{64}$/),
    rows: z.array(employeeImportRowSchema).max(500),
    issues: z.array(employeeImportIssueSchema),
    counts: employeeImportCountsSchema,
    canCommit: z.boolean(),
  })
  .strict()
  .refine(
    (preview) =>
      preview.canCommit ===
      (preview.counts.totalRows > 0 &&
        !preview.issues.some((issue) => issue.severity === "ERROR")),
    { path: ["canCommit"] },
  );

export const employeeImportCommitResultSchema = z
  .object({
    batchId: z.string().uuid(),
    importedEmployees: z.number().int().nonnegative(),
    importedAssignments: z.number().int().nonnegative(),
    idempotent: z.boolean(),
  })
  .strict();

export type EmployeeImportField = z.infer<typeof employeeImportFieldSchema>;
export type EmployeeImportRow = z.infer<typeof employeeImportRowSchema>;
export type EmployeeImportIssue = z.infer<typeof employeeImportIssueSchema>;
export type EmployeeImportPreview = z.infer<typeof employeeImportPreviewSchema>;
export type EmployeeImportCommitResult = z.infer<
  typeof employeeImportCommitResultSchema
>;

export type ParsedEmployeeImport = {
  rows: EmployeeImportRow[];
  issues: EmployeeImportIssue[];
};
