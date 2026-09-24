import { redirect } from "next/navigation";

import { AuthShell } from "@/components/auth/auth-shell";
import { createClient } from "@/lib/supabase/server";

import { OrganizationSetup } from "./organization-setup";

export default async function OnboardingPage({
  searchParams,
}: PageProps<"/onboarding">) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: activeMembership } = await supabase
    .from("organization_memberships")
    .select("id")
    .eq("user_id", user.id)
    .eq("status", "ACTIVE")
    .maybeSingle();

  if (activeMembership) redirect("/dashboard");

  const params = await searchParams;
  const pendingName =
    typeof user.user_metadata.pending_organization_name === "string"
      ? user.user_metadata.pending_organization_name
      : "";

  return (
    <AuthShell
      context="İşletmenizin güvenli çalışma alanını hazırlayın."
      description="Bu işlem sizi şirket hesabının sahibi yapar. Yetki, doğrulanmış oturumunuzdan belirlenir."
      title="Çalışma alanınızı hazırlayın"
    >
      <OrganizationSetup
        autoStart={params.create === "1"}
        defaultOrganizationName={pendingName}
      />
    </AuthShell>
  );
}
