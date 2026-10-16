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

export const expoPushTokenSchema = z
  .string()
  .max(255)
  .regex(/^(?:Exponent|Expo)PushToken\[[A-Za-z0-9_-]+\]$/);

export const pushDevicePlatformSchema = z.enum(["IOS", "ANDROID"]);

export const registerPushDeviceSchema = z
  .object({
    expoPushToken: expoPushTokenSchema,
    platform: pushDevicePlatformSchema,
    deviceLabel: z.string().trim().min(1).max(120).nullable().optional(),
  })
  .strict();

export const pushDeviceSchema = z.object({
  id: z.string().uuid(),
  platform: pushDevicePlatformSchema,
  deviceLabel: z.string().nullable(),
  lastSeenAt: z.string().datetime(),
  revokedAt: z.string().datetime().nullable(),
});

export const pushDeviceIdSchema = z.string().uuid();

export type Notification = z.infer<typeof notificationSchema>;
export type PushDevice = z.infer<typeof pushDeviceSchema>;
export type RegisterPushDeviceInput = z.infer<typeof registerPushDeviceSchema>;
