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
  }, "A server origin is required.");

const semverSchema = z
  .string()
  .regex(
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/,
  );

function isLoopback(hostname: string) {
  const normalized = hostname.replace(/^\[|\]$/g, "");
  return (
    normalized === "localhost" ||
    normalized.endsWith(".localhost") ||
    normalized === "::1" ||
    /^127\./.test(normalized)
  );
}

function isPrivateIpv4(hostname: string) {
  const parts = hostname.split(".");
  if (
    parts.length !== 4 ||
    parts.some((part) => !/^\d{1,3}$/.test(part) || Number(part) > 255)
  ) {
    return false;
  }
  const [first, second] = parts.map(Number);
  return (
    first === 10 ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168)
  );
}

function hasSecretKeyShape(value: string) {
  const normalized = value.toLowerCase();
  if (
    normalized.includes("service_role") ||
    normalized.startsWith("sb_secret_")
  )
    return true;
  const segments = value.split(".");
  if (segments.length !== 3) return false;
  try {
    const encoded = segments[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(globalThis.atob(encoded)) as {
      role?: unknown;
    };
    return payload.role === "service_role";
  } catch {
    return false;
  }
}

export const installationManifestV1Schema = z
  .object({
    prefix: z.literal("EKIPLE-CONNECTION"),
    version: z.literal(1),
    installationId: z.string().uuid(),
    installationName: z.string().trim().min(1).max(120),
    apiOrigin: originSchema,
    supabaseOrigin: originSchema,
    publishableKey: z
      .string()
      .min(10)
      .max(4096)
      .refine(
        (key) => !hasSecretKeyShape(key),
        "A publishable key is required.",
      ),
    serverVersion: semverSchema,
  })
  .strict()
  .superRefine((manifest, context) => {
    const api = new URL(manifest.apiOrigin);
    const supabase = new URL(manifest.supabaseOrigin);
    if (isLoopback(api.hostname) || isLoopback(supabase.hostname)) {
      context.addIssue({
        code: "custom",
        path: ["apiOrigin"],
        message: "Loopback servers cannot be shared.",
      });
      return;
    }
    if (api.protocol === "http:" || supabase.protocol === "http:") {
      const localHosts = [api.hostname, supabase.hostname].every(
        (hostname) => isPrivateIpv4(hostname) || hostname.endsWith(".local"),
      );
      if (
        api.protocol !== "http:" ||
        supabase.protocol !== "http:" ||
        !localHosts
      ) {
        context.addIssue({
          code: "custom",
          path: ["apiOrigin"],
          message: "HTTP is only supported for private LAN servers.",
        });
      }
    }
  });

export type InstallationManifestV1 = z.infer<
  typeof installationManifestV1Schema
>;

export function parseInstallationManifest(
  value: unknown,
): InstallationManifestV1 {
  return installationManifestV1Schema.parse(value);
}

export function isCompatibleServerVersion(
  clientVersion: string,
  serverVersion: string,
) {
  const client = semverSchema.safeParse(clientVersion);
  const server = semverSchema.safeParse(serverVersion);
  if (!client.success || !server.success) return false;
  return client.data.split(".")[0] === server.data.split(".")[0];
}
