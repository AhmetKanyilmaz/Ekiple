import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { listQrEntryPoints } from "@/lib/qr/list";
import { branchSelect, toBranch } from "@/lib/workforce/branch";

import { QrManager } from "./qr-manager";

export default async function QrPage() {
  const { supabase } = await loadAuthorizationRequest();
  const [entryPoints, branches] = await Promise.all([
    listQrEntryPoints(supabase),
    supabase
      .from("branches")
      .select(branchSelect)
      .eq("is_active", true)
      .order("name"),
  ]);
  if (branches.error) throw new Error("Şubeler yüklenemedi");
  return (
    <QrManager
      branches={branches.data.map(toBranch)}
      entryPoints={entryPoints}
    />
  );
}
