import type { Database, QrEntryPoint } from "@workforce/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";

import { ApiProblem } from "@/lib/api/problem";

export async function listQrEntryPoints(
  supabase: SupabaseClient<Database>,
): Promise<QrEntryPoint[]> {
  const [entries, branches, devices] = await Promise.all([
    supabase.from("qr_entry_points").select("*").order("name"),
    supabase.from("branches").select("id, name"),
    supabase
      .from("qr_display_devices")
      .select("id, entry_point_id, name, last_seen_at, revoked_at, created_at")
      .order("created_at", { ascending: false }),
  ]);
  if (entries.error || branches.error || devices.error) {
    throw new ApiProblem("INTERNAL_ERROR", 500);
  }
  const branchNames = new Map(
    branches.data.map((branch) => [branch.id, branch.name]),
  );
  return entries.data.map((entry) => ({
    id: entry.id,
    branchId: entry.branch_id,
    branchName: branchNames.get(entry.branch_id) ?? "Erişilemeyen şube",
    name: entry.name,
    securityVersion: entry.security_version,
    isActive: entry.is_active,
    devices: devices.data
      .filter((device) => device.entry_point_id === entry.id)
      .map((device) => ({
        id: device.id,
        name: device.name,
        lastSeenAt: device.last_seen_at,
        revokedAt: device.revoked_at,
        createdAt: device.created_at,
      })),
  }));
}
