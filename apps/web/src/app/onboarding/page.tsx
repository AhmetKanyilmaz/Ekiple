import { redirect } from "next/navigation";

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
    <main className="grid min-h-screen place-items-center bg-slate-100 px-5 py-10">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-200/60">
        <p className="text-sm font-semibold tracking-[0.14em] text-emerald-800 uppercase">
          Şirket kurulumu
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950">
          Çalışma alanınızı hazırlayın
        </h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          Bu işlem sizi şirket hesabının sahibi yapar. Yetki istemciden değil,
          doğrulanmış oturumunuzdan belirlenir.
        </p>
        <OrganizationSetup
          autoStart={params.create === "1"}
          defaultOrganizationName={pendingName}
        />
      </section>
    </main>
  );
}
