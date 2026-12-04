import { z } from "zod";

const originSchema = z
  .string()
  .url()
  .refine((value) => {
    const url = new URL(value);
    return (
      (url.protocol === "https:" || url.protocol === "http:") &&
      !url.username &&
      !url.password &&
      url.pathname === "/" &&
      !url.search &&
      !url.hash
    );
  }, "A valid origin URL is required.");

const serverSupabaseConfigSchema = z.object({
  APP_URL: originSchema,
  SUPABASE_INTERNAL_URL: originSchema,
  SUPABASE_PUBLIC_URL: originSchema,
  SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  SUPABASE_SECRET_KEY: z.string().min(1),
});

const browserSupabaseConfigSchema = z.object({
  apiOrigin: originSchema,
  supabaseOrigin: originSchema,
  publishableKey: z.string().min(1),
  version: z.literal(1),
});

export type ServerSupabaseConfig = {
  appUrl: string;
  internalUrl: string;
  publicUrl: string;
  publishableKey: string;
  secretKey: string;
};

export type BrowserSupabaseConfig = z.infer<typeof browserSupabaseConfigSchema>;

export function parseServerSupabaseConfig(
  environment: Record<string, string | undefined>,
): ServerSupabaseConfig {
  const parsed = serverSupabaseConfigSchema.parse(environment);
  return {
    appUrl: new URL(parsed.APP_URL).origin,
    internalUrl: new URL(parsed.SUPABASE_INTERNAL_URL).origin,
    publicUrl: new URL(parsed.SUPABASE_PUBLIC_URL).origin,
    publishableKey: parsed.SUPABASE_PUBLISHABLE_KEY,
    secretKey: parsed.SUPABASE_SECRET_KEY,
  };
}

export function getServerSupabaseConfig(): ServerSupabaseConfig {
  return parseServerSupabaseConfig(process.env);
}

export function parseBrowserSupabaseConfig(
  value: unknown,
): BrowserSupabaseConfig {
  const parsed = browserSupabaseConfigSchema.parse(value);
  return {
    ...parsed,
    apiOrigin: new URL(parsed.apiOrigin).origin,
    supabaseOrigin: new URL(parsed.supabaseOrigin).origin,
  };
}

export function getBrowserSupabaseConfig(): BrowserSupabaseConfig {
  if (typeof window === "undefined") {
    const config = getServerSupabaseConfig();
    return parseBrowserSupabaseConfig({
      apiOrigin: config.appUrl,
      supabaseOrigin: config.publicUrl,
      publishableKey: config.publishableKey,
      version: 1,
    });
  }
  if (!window.__EKIPLE_RUNTIME_CONFIG__) {
    throw new Error("Installation runtime configuration is unavailable.");
  }
  return parseBrowserSupabaseConfig(window.__EKIPLE_RUNTIME_CONFIG__);
}

declare global {
  interface Window {
    __EKIPLE_RUNTIME_CONFIG__?: BrowserSupabaseConfig;
  }
}
