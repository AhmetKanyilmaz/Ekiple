import { z } from "zod";

const announcementTitleSchema = z.string().trim().min(2).max(160);
const announcementBodySchema = z.string().trim().min(2).max(5000);
const branchIdSchema = z.string().uuid();
const expiresAtSchema = z
  .string()
  .datetime()
  .refine((value) => new Date(value).getTime() > Date.now(), {
    message: "expiresAt must be in the future",
  })
  .nullable()
  .optional();

const createAnnouncementBase = {
  title: announcementTitleSchema,
  body: announcementBodySchema,
  expiresAt: expiresAtSchema,
};

export const announcementTargetTypeSchema = z.enum([
  "ORGANIZATION",
  "BRANCHES",
]);

export const createAnnouncementSchema = z.discriminatedUnion("targetType", [
  z
    .object({
      ...createAnnouncementBase,
      targetType: z.literal("ORGANIZATION"),
      branchIds: z.array(branchIdSchema).max(0),
    })
    .strict(),
  z
    .object({
      ...createAnnouncementBase,
      targetType: z.literal("BRANCHES"),
      branchIds: z.array(branchIdSchema).min(1).max(100),
    })
    .strict()
    .refine(
      (value) => new Set(value.branchIds).size === value.branchIds.length,
      {
        path: ["branchIds"],
        message: "branchIds must be unique",
      },
    ),
]);

export const withdrawAnnouncementSchema = z
  .object({ reason: z.string().trim().min(10).max(1000) })
  .strict();

export const announcementIdSchema = z.string().uuid();

export const announcementStatusSchema = z.enum([
  "CURRENT",
  "EXPIRED",
  "WITHDRAWN",
]);

export const announcementSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  body: z.string(),
  targetType: announcementTargetTypeSchema,
  branchIds: z.array(z.string().uuid()),
  publishedAt: z.string().datetime(),
  expiresAt: z.string().datetime().nullable(),
  withdrawnAt: z.string().datetime().nullable(),
  withdrawalReason: z.string().nullable(),
  status: announcementStatusSchema,
  readAt: z.string().datetime().nullable().optional(),
  recipientCount: z.number().int().nonnegative().optional(),
  readCount: z.number().int().nonnegative().optional(),
});

export const announcementListQuerySchema = z.object({
  history: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value === "true"),
});

export type Announcement = z.infer<typeof announcementSchema>;
export type AnnouncementTargetType = z.infer<
  typeof announcementTargetTypeSchema
>;
export type CreateAnnouncementInput = z.infer<typeof createAnnouncementSchema>;
export type WithdrawAnnouncementInput = z.infer<
  typeof withdrawAnnouncementSchema
>;
