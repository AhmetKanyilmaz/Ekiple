import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { branchSelect, toBranch } from "@/lib/workforce/branch";
import { listEmployees } from "@/lib/workforce/employee";

import { EmployeeManager } from "./employee-manager";

export default async function EmployeesPage() {
  const { supabase, authorizationContext } = await loadAuthorizationRequest();
  const isOwner = authorizationContext.membership.role === "OWNER";
  const [employees, branchesResult] = await Promise.all([
    listEmployees(supabase, isOwner),
    supabase
      .from("branches")
      .select(branchSelect)
      .eq("is_active", true)
      .order("name"),
  ]);

  if (branchesResult.error) throw new Error("Şubeler yüklenemedi");

  return (
    <EmployeeManager
      branches={branchesResult.data.map(toBranch)}
      employees={employees}
      isOwner={isOwner}
    />
  );
}
