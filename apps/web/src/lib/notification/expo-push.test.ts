import { afterEach, describe, expect, it, vi } from "vitest";

import {
  buildSafePushData,
  sendExpoPushBatch,
  type ExpoPushMessage,
} from "./expo-push";

const originalAccessToken = process.env.EXPO_ACCESS_TOKEN;
const message: ExpoPushMessage = {
  deliveryId: "d1000000-0000-4000-8000-000000000001",
  to: "ExpoPushToken[abc_DEF-123]",
  title: "Vardiya hatırlatması",
  body: "Vardiyanız yaklaşıyor.",
  data: { target: "shift", shiftAssignmentId: "shift-1" },
};

afterEach(() => {
  if (originalAccessToken === undefined) delete process.env.EXPO_ACCESS_TOKEN;
  else process.env.EXPO_ACCESS_TOKEN = originalAccessToken;
  vi.restoreAllMocks();
});

describe("buildSafePushData", () => {
  it("keeps navigation identifiers and drops sensitive fields", () => {
    expect(
      buildSafePushData({
        target: "document",
        documentId: "doc-1",
        branchId: "branch-1",
        documentName: "Health report.pdf",
        accessToken: "secret",
        reportResult: "private",
      }),
    ).toEqual({
      target: "document",
      documentId: "doc-1",
      branchId: "branch-1",
    });
  });
});

describe("sendExpoPushBatch", () => {
  it("is a successful no-op when push is not configured", async () => {
    delete process.env.EXPO_ACCESS_TOKEN;
    const fetchImpl = vi.fn<typeof fetch>();

    await expect(sendExpoPushBatch([message], fetchImpl)).resolves.toEqual({
      status: "DISABLED",
      outcomes: [],
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("maps a successful Expo ticket to delivered", async () => {
    process.env.EXPO_ACCESS_TOKEN = "expo-access-token";
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ data: [{ status: "ok", id: "ticket-1" }] }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );

    await expect(sendExpoPushBatch([message], fetchImpl)).resolves.toEqual({
      status: "COMPLETED",
      outcomes: [
        {
          deliveryId: message.deliveryId,
          status: "DELIVERED",
          providerTicket: "ticket-1",
        },
      ],
    });
  });

  it.each([429, 500, 503])(
    "retries an HTTP %s provider response",
    async (status) => {
      process.env.EXPO_ACCESS_TOKEN = "expo-access-token";
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response("unavailable", { status }));

      const result = await sendExpoPushBatch([message], fetchImpl);

      expect(result.outcomes).toEqual([
        {
          deliveryId: message.deliveryId,
          status: "RETRY",
          errorCode: `HTTP_${status}`,
        },
      ]);
    },
  );

  it("retries a provider timeout without logging the token", async () => {
    process.env.EXPO_ACCESS_TOKEN = "expo-access-token";
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new DOMException("timed out", "TimeoutError"));

    const result = await sendExpoPushBatch([message], fetchImpl);

    expect(result.outcomes[0]).toEqual({
      deliveryId: message.deliveryId,
      status: "RETRY",
      errorCode: "NETWORK_ERROR",
    });
    expect(error).not.toHaveBeenCalled();
  });

  it("marks DeviceNotRegistered as a permanent invalid-token failure", async () => {
    process.env.EXPO_ACCESS_TOKEN = "expo-access-token";
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: [
            {
              status: "error",
              message: "Device is not registered",
              details: { error: "DeviceNotRegistered" },
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    expect((await sendExpoPushBatch([message], fetchImpl)).outcomes).toEqual([
      {
        deliveryId: message.deliveryId,
        status: "FAILED",
        errorCode: "DeviceNotRegistered",
        invalidToken: true,
      },
    ]);
  });
});
