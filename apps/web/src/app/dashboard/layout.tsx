import type { AuthorizationContext } from "@workforce/contracts";
import { redirect } from "next/navigation";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { ApiProblem } from "@/lib/api/problem";
import { shouldRedirectDashboardAccess } from "@/lib/auth/dashboard-access";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";

export default async function DashboardLayout({
  children,
}: LayoutProps<"/dashboard">) {
  let context: AuthorizationContext;
  let unreadNotificationCount = 0;

  try {
    const { authorizationContext, supabase } = await loadAuthorizationRequest();
    context = authorizationContext;
    const { count, error } = await supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .is("read_at", null);
    if (error) throw new ApiProblem("INTERNAL_ERROR", 500);
    unreadNotificationCount = count ?? 0;
  } catch (error) {
    if (shouldRedirectDashboardAccess(error)) redirect("/login");
    throw error;
  }

  return (
    <DashboardShell
      context={context}
      unreadNotificationCount={unreadNotificationCount}
    >
      {children}
    </DashboardShell>
  );
}
