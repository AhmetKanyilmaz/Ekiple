import type { AuthorizationContext } from "@workforce/contracts";
import { redirect } from "next/navigation";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { ApiProblem } from "@/lib/api/problem";
import { loadAuthorizationContext } from "@/lib/auth/authorization-context";

export default async function DashboardLayout({
  children,
}: LayoutProps<"/dashboard">) {
  let context: AuthorizationContext;

  try {
    context = await loadAuthorizationContext();
  } catch (error) {
    if (error instanceof ApiProblem) redirect("/login");
    throw error;
  }

  return <DashboardShell context={context}>{children}</DashboardShell>;
}
