import {
  authorizationContextSchema,
  type AuthorizationContext,
} from "@workforce/contracts";

export async function fetchAuthorizationContext(
  accessToken: string,
): Promise<AuthorizationContext> {
  const apiUrl = process.env.EXPO_PUBLIC_API_URL;

  if (!apiUrl) {
    throw new Error("Mobile API environment is not configured.");
  }

  const response = await fetch(`${apiUrl}/api/v1/session`, {
    headers: {
      authorization: `Bearer ${accessToken}`,
    },
  });
  const body: unknown = await response.json();

  if (!response.ok) {
    throw new Error("TENANT_ACCESS_DENIED");
  }

  if (typeof body !== "object" || body === null || !("data" in body)) {
    throw new Error("INVALID_API_RESPONSE");
  }

  const result = authorizationContextSchema.safeParse(body.data);

  if (!result.success) {
    throw new Error("INVALID_API_RESPONSE");
  }

  return result.data;
}
