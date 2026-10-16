import type { Database } from "@workforce/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { ApiProblem } from "../api/problem";

const shiftMonitorResultSchema = z.object({
  alertsResolved: z.number().int().nonnegative(),
  noShowsCreated: z.number().int().nonnegative(),
  remindersCreated: z.number().int().nonnegative(),
});

export type ShiftMonitorResult = z.infer<typeof shiftMonitorResultSchema>;

export async function runShiftMonitor(
  supabase: SupabaseClient<Database>,
): Promise<ShiftMonitorResult> {
  const { data, error } = await supabase.rpc("run_shift_monitor");
  if (error) throw new ApiProblem("INTERNAL_ERROR", 500);

  const result = shiftMonitorResultSchema.safeParse(data);
  if (!result.success) throw new ApiProblem("INTERNAL_ERROR", 500);
  return result.data;
}
