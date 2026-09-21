import "server-only";

import { z } from "zod";

const serverEnvironmentSchema = z.object({
  SUPABASE_SECRET_KEY: z.string().min(1),
  APP_URL: z.string().url(),
  QR_SIGNING_SECRET: z.string().min(32),
});

export function getServerEnvironment() {
  return serverEnvironmentSchema.parse({
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
    APP_URL: process.env.APP_URL,
    QR_SIGNING_SECRET: process.env.QR_SIGNING_SECRET,
  });
}
