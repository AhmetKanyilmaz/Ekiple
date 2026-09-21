import type { Branch } from "@workforce/contracts";

import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { branchSelect, toBranch } from "@/lib/workforce/branch";

import { BranchManager } from "./branch-manager";

export default async function BranchesPage() {
  const { supabase, authorizationContext } = await loadAuthorizationRequest();
  const { data, error } = await supabase
    .from("branches")
    .select(branchSelect)
    .order("is_active", { ascending: false })
    .order("name");

  if (error) throw new Error("Şubeler yüklenemedi");

  const branches: Branch[] = data.map(toBranch);

  return (
    <BranchManager
      branches={branches}
      canManage={authorizationContext.membership.role === "OWNER"}
    />
  );
}
