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
