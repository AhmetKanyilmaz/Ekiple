import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { Database } from "@workforce/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";

import { deliverPendingPushNotifications } from "./push-delivery";

const originalAccessToken = process.env.EXPO_ACCESS_TOKEN;

afterEach(() => {
  if (originalAccessToken === undefined) delete process.env.EXPO_ACCESS_TOKEN;
  else process.env.EXPO_ACCESS_TOKEN = originalAccessToken;
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("deliverPendingPushNotifications", () => {
  it("leaves in-app records and pending deliveries untouched in demo mode", async () => {
    vi.stubEnv("DEMO_MODE", "true");
    vi.stubEnv("DEMO_OWNER_USER_ID", "d3000000-0000-4000-8000-000000001001");
    vi.stubEnv("EXPO_ACCESS_TOKEN", "configured-but-disabled");
    const rpc = vi.fn().mockResolvedValue({ data: [], error: null });
    const fetchImpl = vi.fn<typeof fetch>();
    const client = { rpc } as unknown as SupabaseClient<Database>;
    await expect(
      deliverPendingPushNotifications(client, fetchImpl),
    ).resolves.toEqual({
      status: "DISABLED",
      claimed: 0,
      delivered: 0,
      retry: 0,
      failed: 0,
    });
    expect(rpc).not.toHaveBeenCalled();
    expect(fetchImpl).not.toHaveBeenCalled();
  });
  it("does not claim work when push is disabled", async () => {
    delete process.env.EXPO_ACCESS_TOKEN;
    const rpc = vi.fn();
    const client = { rpc } as unknown as SupabaseClient<Database>;

    await expect(
      deliverPendingPushNotifications(client, vi.fn<typeof fetch>()),
    ).resolves.toEqual({
      status: "DISABLED",
      claimed: 0,
      delivered: 0,
      retry: 0,
      failed: 0,
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("delivers a claimed notification and records its provider ticket", async () => {
    process.env.EXPO_ACCESS_TOKEN = "expo-access-token";
    const rpc = vi
      .fn()
      .mockResolvedValueOnce({
        data: [
          {
            claimToken: "e1000000-0000-4000-8000-000000000001",
            deliveryId: "d1000000-0000-4000-8000-000000000001",
            expoPushToken: "ExpoPushToken[abc_DEF-123]",
            title: "Vardiya hatırlatması",
            body: "Vardiyanız yaklaşıyor.",
            payload: { target: "shift", shiftAssignmentId: "shift-1" },
          },
        ],
        error: null,
      })
      .mockResolvedValueOnce({ data: null, error: null });
    const client = { rpc } as unknown as SupabaseClient<Database>;
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ data: [{ status: "ok", id: "ticket-1" }] }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );

    await expect(
      deliverPendingPushNotifications(client, fetchImpl),
    ).resolves.toEqual({
      status: "COMPLETED",
      claimed: 1,
      delivered: 1,
      retry: 0,
      failed: 0,
    });
    expect(rpc).toHaveBeenLastCalledWith("record_push_delivery_result", {
      p_delivery_id: "d1000000-0000-4000-8000-000000000001",
      p_claim_token: "e1000000-0000-4000-8000-000000000001",
      p_error_code: null,
      p_invalid_token: false,
      p_provider_ticket: "ticket-1",
      p_status: "DELIVERED",
    });
  });

  it("records the rest of a batch when one result write fails", async () => {
    process.env.EXPO_ACCESS_TOKEN = "expo-access-token";
    const claimed = [1, 2].map((value) => ({
      claimToken: `e1000000-0000-4000-8000-00000000000${value}`,
      deliveryId: `d1000000-0000-4000-8000-00000000000${value}`,
      expoPushToken: `ExpoPushToken[token-${value}]`,
      title: "Güncelleme",
      body: "Yeni bildiriminiz var.",
      payload: {},
    }));
    const rpc = vi
      .fn()
      .mockResolvedValueOnce({ data: claimed, error: null })
      .mockResolvedValueOnce({ data: null, error: { code: "XX000" } })
      .mockResolvedValueOnce({ data: null, error: null });
    const client = { rpc } as unknown as SupabaseClient<Database>;
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: [
            { status: "ok", id: "ticket-1" },
            { status: "ok", id: "ticket-2" },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    await expect(
      deliverPendingPushNotifications(client, fetchImpl),
    ).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
    expect(rpc).toHaveBeenCalledTimes(3);
  });
});
