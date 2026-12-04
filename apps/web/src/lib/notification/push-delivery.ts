import type { Database } from "@workforce/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { ApiProblem } from "../api/problem";
import { getDemoPolicy } from "../demo/policy";
import { sendExpoPushBatch, type ExpoPushMessage } from "./expo-push";

const claimedDeliverySchema = z.object({
  claimToken: z.string().uuid(),
  deliveryId: z.string().uuid(),
  expoPushToken: z.string(),
  title: z.string(),
  body: z.string(),
  payload: z.record(z.string(), z.unknown()),
});

export async function deliverPendingPushNotifications(
  supabase: SupabaseClient<Database>,
  fetchImpl: typeof fetch = fetch,
) {
  if (getDemoPolicy().enabled || !process.env.EXPO_ACCESS_TOKEN) {
    return emptyResult("DISABLED" as const);
  }

  const { data, error } = await supabase.rpc("claim_push_deliveries", {
    p_limit: 50,
  });
  if (error) throw new ApiProblem("INTERNAL_ERROR", 500);
  const claimed = z.array(claimedDeliverySchema).safeParse(data);
  if (!claimed.success) throw new ApiProblem("INTERNAL_ERROR", 500);

  const messages: ExpoPushMessage[] = claimed.data.map((delivery) => ({
    deliveryId: delivery.deliveryId,
    to: delivery.expoPushToken,
    title: delivery.title,
    body: delivery.body,
    data: delivery.payload,
  }));
  const batch = await sendExpoPushBatch(messages, fetchImpl);
  if (batch.status === "DISABLED") return emptyResult("DISABLED" as const);

  const claimsByDeliveryId = new Map(
    claimed.data.map((delivery) => [delivery.deliveryId, delivery.claimToken]),
  );
  const recordResults = await Promise.allSettled(
    batch.outcomes.map(async (outcome) => {
      const claimToken = claimsByDeliveryId.get(outcome.deliveryId);
      if (!claimToken) throw new ApiProblem("INTERNAL_ERROR", 500);
      const { error: recordError } = await supabase.rpc(
        "record_push_delivery_result",
        {
          p_claim_token: claimToken,
          p_delivery_id: outcome.deliveryId,
          p_status: outcome.status,
          p_provider_ticket: outcome.providerTicket ?? null,
          p_error_code: outcome.errorCode ?? null,
          p_invalid_token: outcome.invalidToken ?? false,
        },
      );
      if (recordError) throw new ApiProblem("INTERNAL_ERROR", 500);
    }),
  );
  if (recordResults.some((result) => result.status === "rejected")) {
    throw new ApiProblem("INTERNAL_ERROR", 500);
  }

  return {
    status: "COMPLETED" as const,
    claimed: claimed.data.length,
    delivered: batch.outcomes.filter((item) => item.status === "DELIVERED")
      .length,
    retry: batch.outcomes.filter((item) => item.status === "RETRY").length,
    failed: batch.outcomes.filter((item) => item.status === "FAILED").length,
  };
}

function emptyResult(status: "DISABLED") {
  return { status, claimed: 0, delivered: 0, retry: 0, failed: 0 };
}
