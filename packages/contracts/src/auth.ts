import { z } from "zod";

export const membershipRoleSchema = z.enum(["OWNER", "MANAGER", "EMPLOYEE"]);
export const membershipStatusSchema = z.enum(["INVITED", "ACTIVE", "INACTIVE"]);

export const authorizationContextSchema = z.object({
  user: z.object({
    id: z.string().uuid(),
    email: z.string().email().nullable(),
  }),
  profile: z.object({
    displayName: z.string().nullable(),
  }),
  membership: z.object({
    id: z.string().uuid(),
    role: membershipRoleSchema,
    status: z.literal("ACTIVE"),
  }),
  organization: z.object({
    id: z.string().uuid(),
    name: z.string(),
    timezone: z.literal("Europe/Istanbul"),
    settings: z.record(z.string(), z.unknown()),
  }),
});

export type MembershipRole = z.infer<typeof membershipRoleSchema>;
export type MembershipStatus = z.infer<typeof membershipStatusSchema>;
export type AuthorizationContext = z.infer<typeof authorizationContextSchema>;
