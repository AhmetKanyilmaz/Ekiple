import type { Database } from "@workforce/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { ApiProblem } from "../api/problem";

const documentExpiryResultSchema = z.object({
  documentsMatched: z.number().int().nonnegative(),
  notificationsCreated: z.number().int().nonnegative(),
});

export type DocumentExpiryResult = z.infer<typeof documentExpiryResultSchema>;

export async function runDocumentExpiryDetection(
  supabase: SupabaseClient<Database>,
  today: string,
): Promise<DocumentExpiryResult> {
  const { data, error } = await supabase.rpc("detect_expiring_documents", {
    p_today: today,
  });
  if (error) throw new ApiProblem("INTERNAL_ERROR", 500);

  const result = documentExpiryResultSchema.safeParse(data);
  if (!result.success) throw new ApiProblem("INTERNAL_ERROR", 500);
  return result.data;
}
