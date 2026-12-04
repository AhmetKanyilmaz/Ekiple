import "server-only";

import { z } from "zod";

const serverEnvironmentSchema = z.object({
  SUPABASE_SECRET_KEY: z.string().min(1),
  APP_URL: z.string().url(),
  QR_SIGNING_SECRET: z.string().min(32),
  SUPABASE_SERVER_URL: z.string().url().optional(),
});

const demoEnvironmentSchema = z
  .object({
    DEMO_MODE: z.enum(["true", "false"]).default("false"),
    DEMO_OWNER_USER_ID: z.string().optional(),
  })
  .superRefine((environment, context) => {
    if (
      environment.DEMO_MODE === "true" &&
      !z.string().uuid().safeParse(environment.DEMO_OWNER_USER_ID).success
    ) {
      context.addIssue({
        code: "custom",
        path: ["DEMO_OWNER_USER_ID"],
        message: "A valid demo owner UUID is required in demo mode.",
      });
    }
  });

export function getDemoEnvironment() {
  const environment = demoEnvironmentSchema.parse({
    DEMO_MODE: process.env.DEMO_MODE,
    DEMO_OWNER_USER_ID: process.env.DEMO_OWNER_USER_ID,
  });
  return { ...environment, DEMO_MODE: environment.DEMO_MODE === "true" };
}

export function getServerEnvironment() {
  const environment = serverEnvironmentSchema.parse({
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
    APP_URL: process.env.APP_URL,
    QR_SIGNING_SECRET: process.env.QR_SIGNING_SECRET,
    SUPABASE_SERVER_URL: process.env.SUPABASE_SERVER_URL,
  });
  const demo = getDemoEnvironment();
  if (demo.DEMO_MODE) {
    z.string()
      .url()
      .refine((value) => {
        const url = new URL(value);
        return (
          url.protocol === "https:" &&
          /^[a-z0-9]{20}\.supabase\.co$/.test(url.hostname) &&
          !url.port &&
          !url.username &&
          !url.password &&
          url.pathname === "/" &&
          !url.search &&
          !url.hash
        );
      }, "A trusted Supabase server origin is required in demo mode.")
      .parse(environment.SUPABASE_SERVER_URL);
  }
  return { ...environment, ...demo };
}
