import { z } from "zod";

const nullableText = (maximum: number) =>
  z
    .string()
    .trim()
    .max(maximum)
    .transform((value) => value || null)
    .nullable()
    .optional();

export const branchSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  address: z.string().nullable(),
  description: z.string().nullable(),
  workingHours: z.record(z.string(), z.unknown()),
  isActive: z.boolean(),
  deactivatedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const createBranchSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    address: nullableText(500),
    description: nullableText(1_000),
  })
  .strict();

export const updateBranchSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    address: nullableText(500),
    description: nullableText(1_000),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0);

export const branchIdSchema = z.string().uuid();

export type Branch = z.infer<typeof branchSchema>;
export type CreateBranchInput = z.infer<typeof createBranchSchema>;
export type UpdateBranchInput = z.infer<typeof updateBranchSchema>;

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)));

export const employeeStatusSchema = z.enum(["ACTIVE", "INACTIVE"]);
export const branchAssignmentTypeSchema = z.enum(["PRIMARY", "SUPPORT"]);

export const employeeBranchAssignmentSchema = z.object({
  id: z.string().uuid(),
  branchId: z.string().uuid(),
  branchName: z.string(),
  type: branchAssignmentTypeSchema,
  startDate: dateSchema,
  endDate: dateSchema.nullable(),
});

export const employeeSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string(),
  employeeNumber: z.string(),
  jobTitle: z.string().nullable(),
  employmentStartDate: dateSchema,
  status: employeeStatusSchema,
  email: z.string().email().nullable(),
  phone: z.string().nullable(),
  membership: z
    .object({
      id: z.string().uuid(),
      role: z.enum(["MANAGER", "EMPLOYEE"]),
      status: z.enum(["INVITED", "ACTIVE", "INACTIVE"]),
    })
    .nullable(),
  assignments: z.array(employeeBranchAssignmentSchema),
});

export const createEmployeeSchema = z
  .object({
    primaryBranchId: z.string().uuid(),
    fullName: z.string().trim().min(2).max(160),
    employeeNumber: z.string().trim().min(1).max(50),
    email: z.string().trim().toLowerCase().email().max(320),
    phone: nullableText(30),
    jobTitle: nullableText(120),
    employmentStartDate: dateSchema,
  })
  .strict();

export const updateEmployeeSchema = z
  .object({
    fullName: z.string().trim().min(2).max(160).optional(),
    employeeNumber: z.string().trim().min(1).max(50).optional(),
    email: z.string().trim().toLowerCase().email().max(320).optional(),
    phone: nullableText(30),
    jobTitle: nullableText(120),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0);

export const inviteEmployeeSchema = z
  .object({ role: z.enum(["EMPLOYEE", "MANAGER"]).default("EMPLOYEE") })
  .strict();

export const employeeActivationTokenSchema = z
  .string()
  .length(43)
  .regex(/^[A-Za-z0-9_-]+$/);

export const employeeActivationQrPayloadSchema = z
  .object({
    type: z.literal("WORKFORCE_EMPLOYEE_ACTIVATION"),
    version: z.literal(1),
    token: employeeActivationTokenSchema,
  })
  .strict();

export const employeeActivationSchema = z.object({
  employeeId: z.string().uuid(),
  employeeName: z.string(),
  email: z.string().email(),
  expiresAt: z.string().datetime(),
  qrPayload: z.string().min(1),
});

export const completeEmployeeActivationSchema = z
  .object({
    token: employeeActivationTokenSchema,
    password: z
      .string()
      .min(10)
      .max(128)
      .regex(/[a-z]/)
      .regex(/[A-Z]/)
      .regex(/[0-9]/)
      .regex(/[^A-Za-z0-9]/),
  })
  .strict();

export const completedEmployeeActivationSchema = z.object({
  email: z.string().email(),
});

export type EmployeeActivation = z.infer<typeof employeeActivationSchema>;
export type EmployeeActivationQrPayload = z.infer<
  typeof employeeActivationQrPayloadSchema
>;
export type CompleteEmployeeActivationInput = z.infer<
  typeof completeEmployeeActivationSchema
>;

export const createEmployeeAssignmentSchema = z
  .object({
    branchId: z.string().uuid(),
    type: branchAssignmentTypeSchema,
    startDate: dateSchema,
    endDate: dateSchema.nullable().optional(),
  })
  .strict()
  .refine((value) => !value.endDate || value.endDate >= value.startDate, {
    path: ["endDate"],
  });

export const transferEmployeeSchema = z
  .object({ branchId: z.string().uuid(), startDate: dateSchema })
  .strict();

export const endAssignmentSchema = z.object({ endDate: dateSchema }).strict();

export const employeeIdSchema = z.string().uuid();

export type Employee = z.infer<typeof employeeSchema>;
export type EmployeeBranchAssignment = z.infer<
  typeof employeeBranchAssignmentSchema
>;
export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;

export const managerBranchAssignmentSchema = z.object({
  id: z.string().uuid(),
  managerEmployeeId: z.string().uuid(),
  managerName: z.string(),
  branchId: z.string().uuid(),
  branchName: z.string(),
  startDate: dateSchema,
  endDate: dateSchema.nullable(),
});

export const createManagerBranchAssignmentSchema = z
  .object({
    managerEmployeeId: z.string().uuid(),
    branchId: z.string().uuid(),
    startDate: dateSchema,
    endDate: dateSchema.nullable().optional(),
  })
  .strict()
  .refine((value) => !value.endDate || value.endDate >= value.startDate, {
    path: ["endDate"],
  });

export type ManagerBranchAssignment = z.infer<
  typeof managerBranchAssignmentSchema
>;
