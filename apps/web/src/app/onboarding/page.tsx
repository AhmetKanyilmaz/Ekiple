import { redirect } from "next/navigation";

import { AuthShell } from "@/components/auth/auth-shell";
import { createClient } from "@/lib/supabase/server";

export default async function OnboardingPage() {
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

  return (
    <AuthShell
      context="Ekiple işletme alanınız güvenli kurulumla başlar."
      description="Yeni şirket hesabı yalnızca yerel kurulum bağlantısıyla oluşturulabilir."
      title="Kurulum bağlantısı gerekiyor"
    >
      <p className="mt-7 text-sm leading-6 text-slate-600">
        İlk yönetici hesabınızı oluşturmak için kurulum bilgisayarında üretilen
        süreli bağlantıyı açın. Bu oturumda şirket oluşturma devre dışıdır.
        Kurulum bağlantısı elinizde değilse kurulumu yöneten kişiden yeni bir
        bağlantı isteyin.
      </p>
    </AuthShell>
  );
}
