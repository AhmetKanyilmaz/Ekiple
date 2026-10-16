const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const safeDataKeys = new Set([
  "target",
  "notificationId",
  "shiftAssignmentId",
  "leaveRequestId",
  "announcementId",
  "documentId",
  "alertId",
  "branchId",
]);

export type ExpoPushMessage = {
  deliveryId: string;
  to: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
};

export type PushDeliveryOutcome = {
  deliveryId: string;
  status: "DELIVERED" | "RETRY" | "FAILED";
  providerTicket?: string;
  errorCode?: string;
  invalidToken?: boolean;
};

export type PushBatchResult = {
  status: "DISABLED" | "COMPLETED";
  outcomes: PushDeliveryOutcome[];
};

export function buildSafePushData(payload: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(payload).filter(
      ([key, value]) =>
        safeDataKeys.has(key) &&
        (typeof value === "string" ||
          typeof value === "number" ||
          typeof value === "boolean"),
    ),
  );
}

export async function sendExpoPushBatch(
  messages: ExpoPushMessage[],
  fetchImpl: typeof fetch = fetch,
): Promise<PushBatchResult> {
  const accessToken = process.env.EXPO_ACCESS_TOKEN;
  if (!accessToken) return { status: "DISABLED", outcomes: [] };
  if (messages.length === 0) return { status: "COMPLETED", outcomes: [] };

  let response: Response;
  try {
    response = await fetchImpl(EXPO_PUSH_URL, {
      method: "POST",
      headers: {
        accept: "application/json",
        authorization: `Bearer ${accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(
        messages.map(({ to, title, body, data }) => ({
          to,
          title,
          body,
          data: buildSafePushData(data),
          sound: "default",
        })),
      ),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return {
      status: "COMPLETED",
      outcomes: retryAll(messages, "NETWORK_ERROR"),
    };
  }

  if (!response.ok) {
    const retry = response.status === 429 || response.status >= 500;
    return {
      status: "COMPLETED",
      outcomes: messages.map(({ deliveryId }) => ({
        deliveryId,
        status: retry ? "RETRY" : "FAILED",
        errorCode: `HTTP_${response.status}`,
      })),
    };
  }

  let tickets: unknown;
  try {
    tickets = ((await response.json()) as { data?: unknown }).data;
  } catch {
    return {
      status: "COMPLETED",
      outcomes: retryAll(messages, "INVALID_RESPONSE"),
    };
  }
  if (!Array.isArray(tickets)) {
    return {
      status: "COMPLETED",
      outcomes: retryAll(messages, "INVALID_RESPONSE"),
    };
  }

  return {
    status: "COMPLETED",
    outcomes: messages.map((message, index) =>
      mapTicket(message.deliveryId, tickets[index]),
    ),
  };
}

function retryAll(messages: ExpoPushMessage[], errorCode: string) {
  return messages.map(({ deliveryId }) => ({
    deliveryId,
    status: "RETRY" as const,
    errorCode,
  }));
}

function mapTicket(deliveryId: string, ticket: unknown): PushDeliveryOutcome {
  if (!ticket || typeof ticket !== "object") {
    return { deliveryId, status: "RETRY", errorCode: "INVALID_RESPONSE" };
  }
  const value = ticket as Record<string, unknown>;
  if (value.status === "ok" && typeof value.id === "string") {
    return { deliveryId, status: "DELIVERED", providerTicket: value.id };
  }
  const details =
    value.details && typeof value.details === "object"
      ? (value.details as Record<string, unknown>)
      : {};
  const errorCode =
    typeof details.error === "string" ? details.error : "PROVIDER_ERROR";
  if (errorCode === "DeviceNotRegistered") {
    return {
      deliveryId,
      status: "FAILED",
      errorCode,
      invalidToken: true,
    };
  }
  return { deliveryId, status: "FAILED", errorCode };
}
