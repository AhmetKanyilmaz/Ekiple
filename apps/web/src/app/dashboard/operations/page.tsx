import { redirect } from "next/navigation";

import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { loadOperationItems } from "@/lib/operations/load";

import { OperationsView } from "./operations-view";

export default async function OperationsPage() {
  const { authorizationContext, supabase } = await loadAuthorizationRequest();
  if (authorizationContext.membership.role === "EMPLOYEE")
    redirect("/dashboard");

  return <OperationsView items={await loadOperationItems(supabase)} />;
}
