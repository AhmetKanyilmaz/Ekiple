import { PageHeader } from "@/components/ui/page-header";
import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { listEmployees } from "@/lib/workforce/employee";

import { DocumentManager } from "./document-manager";

export default async function DocumentsPage({
  searchParams,
}: {
  searchParams: Promise<{ employeeId?: string }>;
}) {
  const { supabase, authorizationContext } = await loadAuthorizationRequest();
  if (authorizationContext.membership.role === "EMPLOYEE") {
    return (
      <div className="space-y-6">
        <PageHeader
          description="Belgelerinize mobil uygulamadaki profil alanından ulaşabilirsiniz."
          title="Belgelerim"
        />
      </div>
    );
  }

  const employees = await listEmployees(
    supabase,
    authorizationContext.membership.role === "OWNER",
  );
  const { employeeId } = await searchParams;
  return (
    <DocumentManager
      employees={employees}
      initialEmployeeId={employeeId}
      isOwner={authorizationContext.membership.role === "OWNER"}
    />
  );
}
