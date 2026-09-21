import { z } from "zod";

export const qrEntryPointSchema = z.object({
  id: z.string().uuid(),
  branchId: z.string().uuid(),
  branchName: z.string(),
  name: z.string(),
  securityVersion: z.number().int().positive(),
  isActive: z.boolean(),
  devices: z.array(
    z.object({
      id: z.string().uuid(),
      name: z.string(),
      lastSeenAt: z.string().datetime().nullable(),
      revokedAt: z.string().datetime().nullable(),
      createdAt: z.string().datetime(),
    }),
  ),
});

export const createQrEntryPointSchema = z
  .object({
    branchId: z.string().uuid(),
    name: z.string().trim().min(2).max(120),
  })
  .strict();

export const configureQrEntryPointSchema = z
  .object({
    isActive: z.boolean(),
    rotateSecurity: z.boolean().default(false),
  })
  .strict();

export const pairQrDisplaySchema = z
  .object({
    pairingToken: z.string().min(20).max(300),
    deviceName: z.string().trim().min(2).max(120),
  })
  .strict();

export type QrEntryPoint = z.infer<typeof qrEntryPointSchema>;
