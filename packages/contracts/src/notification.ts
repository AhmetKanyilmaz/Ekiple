import { z } from "zod";

export const notificationTypeSchema = z.enum([
  "CORRECTION_SUBMITTED",
  "CORRECTION_APPROVED",
  "CORRECTION_REJECTED",
  "MISSING_CHECKOUT",
  "SHIFT_ASSIGNED",
  "ACCOUNT",
  "LEAVE_SUBMITTED",
  "LEAVE_APPROVED",
  "LEAVE_REJECTED",
  "LEAVE_CANCELLED",
  "SHIFT_REMINDER",
  "NO_SHOW",
  "ANNOUNCEMENT",
  "DOCUMENT_EXPIRING",
]);

export const notificationSchema = z.object({
  id: z.string().uuid(),
  notificationType: notificationTypeSchema,
  title: z.string(),
  body: z.string(),
  payload: z.record(z.string(), z.unknown()),
  readAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
});

export const markNotificationReadSchema = z
  .object({ id: z.string().uuid() })
  .strict();

export type Notification = z.infer<typeof notificationSchema>;
