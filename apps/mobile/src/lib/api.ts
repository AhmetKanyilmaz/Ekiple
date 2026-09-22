import {
  authorizationContextSchema,
  type ApiFailure,
  type ApiSuccess,
  type AuthorizationContext,
} from "@workforce/contracts";

import { supabase } from "./supabase";

export class MobileApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code);
  }
}

export async function apiRequest<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const apiUrl = process.env.EXPO_PUBLIC_API_URL;
  if (!apiUrl) throw new Error("Mobile API environment is not configured.");
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new MobileApiError("AUTH_REQUIRED", 401);

  let response: Response;
  try {
    response = await fetch(`${apiUrl}${path}`, {
      ...init,
      headers: {
        authorization: `Bearer ${data.session.access_token}`,
        ...(init?.body ? { "content-type": "application/json" } : {}),
        ...init?.headers,
      },
    });
  } catch {
    throw new MobileApiError("NETWORK_ERROR", 0);
  }
  const body = (await response.json()) as ApiSuccess<T> | ApiFailure;
  if (!response.ok || !("data" in body)) {
    throw new MobileApiError(
      "error" in body ? body.error.code : "INVALID_API_RESPONSE",
      response.status,
    );
  }
  return body.data;
}

export async function fetchAuthorizationContext(
  accessToken?: string,
): Promise<AuthorizationContext> {
  const value = await apiRequest<unknown>(
    "/api/v1/session",
    accessToken
      ? { headers: { authorization: `Bearer ${accessToken}` } }
      : undefined,
  );
  const result = authorizationContextSchema.safeParse(value);
  if (!result.success) throw new MobileApiError("INVALID_API_RESPONSE", 500);
  return result.data;
}
