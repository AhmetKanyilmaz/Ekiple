import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { listLeaveBalances, listLeaveRequests } from "@/lib/leave/service";
import { listEmployees } from "@/lib/workforce/employee";

import { LeaveManager } from "./leave-manager";

export default async function LeavesPage() {
  const { supabase, authorizationContext } = await loadAuthorizationRequest();
  const isOwner = authorizationContext.membership.role === "OWNER";
  const [requests, balances, employees] = await Promise.all([
    listLeaveRequests(supabase),
    listLeaveBalances(supabase),
    listEmployees(supabase, isOwner),
  ]);
  return (
    <LeaveManager
      balances={balances}
      employees={employees}
      isOwner={isOwner}
      requests={requests}
    />
  );
}
