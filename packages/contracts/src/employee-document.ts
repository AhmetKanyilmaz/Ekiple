import { z } from "zod";

export const employeeDocumentStatusSchema = z.enum(["CURRENT", "SUPERSEDED"]);
export const documentMimeTypeSchema = z.enum([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);

export const createDocumentTypeSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    requiresExpiry: z.boolean(),
    reminderDays: z.array(z.number().int().min(1).max(365)).max(20),
  })
  .strict()
  .refine(
    (value) => new Set(value.reminderDays).size === value.reminderDays.length,
    { path: ["reminderDays"], message: "reminderDays must be unique" },
  );

export const documentFileMetadataSchema = z
  .object({
    displayName: z.string().trim().min(1).max(160),
    mimeType: documentMimeTypeSchema,
    sizeBytes: z
      .number()
      .int()
      .positive()
      .max(5 * 1024 * 1024),
  })
  .strict();

const employeeDocumentDatesSchema = z
  .object({
    issuedOn: z.string().date().nullable(),
    expiresOn: z.string().date().nullable(),
    requiresExpiry: z.boolean(),
  })
  .superRefine((value, context) => {
    if (value.requiresExpiry && value.expiresOn === null) {
      context.addIssue({
        code: "custom",
        path: ["expiresOn"],
        message: "expiry is required for this document type",
      });
    }
    if (
      value.issuedOn !== null &&
      value.expiresOn !== null &&
      value.expiresOn < value.issuedOn
    ) {
      context.addIssue({
        code: "custom",
        path: ["expiresOn"],
        message: "expiry must not precede issue date",
      });
    }
  });

export function validateEmployeeDocumentDates(input: {
  issuedOn: string | null;
  expiresOn: string | null;
  requiresExpiry: boolean;
}) {
  return employeeDocumentDatesSchema.safeParse(input);
}

export const documentIdSchema = z.string().uuid();
export const employeeIdDocumentParamsSchema = z
  .object({ employeeId: z.string().uuid() })
  .strict();

const optionalDocumentDateSchema = z
  .union([z.string().date(), z.literal("")])
  .transform((value) => value || null);

export const createEmployeeDocumentFieldsSchema = z
  .object({
    documentTypeId: z.string().uuid(),
    displayName: z.string().trim().min(1).max(160),
    issuedOn: optionalDocumentDateSchema,
    expiresOn: optionalDocumentDateSchema,
  })
  .strict()
  .refine(
    (value) =>
      value.issuedOn === null ||
      value.expiresOn === null ||
      value.expiresOn >= value.issuedOn,
    { path: ["expiresOn"], message: "expiry must not precede issue date" },
  );

export const replaceEmployeeDocumentFieldsSchema = z
  .object({
    displayName: z.string().trim().min(1).max(160),
    issuedOn: optionalDocumentDateSchema,
    expiresOn: optionalDocumentDateSchema,
  })
  .strict()
  .refine(
    (value) =>
      value.issuedOn === null ||
      value.expiresOn === null ||
      value.expiresOn >= value.issuedOn,
    { path: ["expiresOn"], message: "expiry must not precede issue date" },
  );

export const employeeDocumentSchema = z.object({
  id: z.string().uuid(),
  employeeId: z.string().uuid(),
  documentTypeId: z.string().uuid(),
  documentTypeName: z.string(),
  displayName: z.string(),
  mimeType: documentMimeTypeSchema,
  sizeBytes: z.number().int().positive(),
  issuedOn: z.string().date().nullable(),
  expiresOn: z.string().date().nullable(),
  status: employeeDocumentStatusSchema,
  version: z.number().int().positive(),
  createdAt: z.string().datetime(),
});

export type CreateDocumentTypeInput = z.infer<typeof createDocumentTypeSchema>;
export type EmployeeDocument = z.infer<typeof employeeDocumentSchema>;
export type EmployeeDocumentStatus = z.infer<
  typeof employeeDocumentStatusSchema
>;
