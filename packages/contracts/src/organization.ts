import { z } from "zod";

export const strongPasswordSchema = z
  .string()
  .min(10)
  .max(128)
  .regex(/[a-z]/)
  .regex(/[A-Z]/)
  .regex(/[0-9]/)
  .regex(/[^A-Za-z0-9]/);

export const ownerSignUpSchema = z
  .object({
    organizationName: z.string().trim().min(2).max(120),
    fullName: z.string().trim().min(2).max(120),
    email: z.string().trim().toLowerCase().email().max(320),
    password: strongPasswordSchema,
    passwordConfirmation: z.string(),
  })
  .strict()
  .refine((input) => input.password === input.passwordConfirmation, {
    path: ["passwordConfirmation"],
    message: "Passwords do not match",
  });

export const installationBootstrapSchema = z
  .object({
    token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    organizationName: z.string().trim().min(2).max(120),
    fullName: z.string().trim().min(2).max(120),
    email: z.string().trim().toLowerCase().email().max(320),
    password: strongPasswordSchema,
    passwordConfirmation: z.string(),
  })
  .strict()
  .refine((input) => input.password === input.passwordConfirmation, {
    path: ["passwordConfirmation"],
    message: "Passwords do not match",
  });

export const createOwnerOrganizationSchema = z
  .object({
    organizationName: z.string().trim().min(2).max(120),
  })
  .strict();

export const ownerOrganizationCreatedSchema = z.object({
  organizationId: z.string().uuid(),
});

export type OwnerSignUpInput = z.infer<typeof ownerSignUpSchema>;
export type InstallationBootstrapInput = z.infer<
  typeof installationBootstrapSchema
>;
export type CreateOwnerOrganizationInput = z.infer<
  typeof createOwnerOrganizationSchema
>;
