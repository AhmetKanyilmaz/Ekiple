import type { Branch } from "@workforce/contracts";
import { redirect } from "next/navigation";

import { listAnnouncements } from "@/lib/announcement/service";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { branchSelect, toBranch } from "@/lib/workforce/branch";

import { AnnouncementManager } from "./announcement-manager";

export default async function AnnouncementsPage() {
  const { supabase, authorizationContext } = await loadAuthorizationRequest();
  const role = authorizationContext.membership.role;
  if (role === "EMPLOYEE") redirect("/dashboard");

  const [announcements, branchesResult] = await Promise.all([
    listAnnouncements(supabase, role, { history: true }),
    supabase
      .from("branches")
      .select(branchSelect)
      .eq("is_active", true)
      .order("name"),
  ]);
  if (branchesResult.error) throw new Error("Şubeler yüklenemedi");

  const branches: Branch[] = branchesResult.data.map(toBranch);
  return (
    <AnnouncementManager
      announcements={announcements}
      branches={branches.map((branch) => ({
        id: branch.id,
        name: branch.name,
      }))}
      role={role}
    />
  );
}
