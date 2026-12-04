import { notFound, redirect } from "next/navigation";
import Link from "next/link";

import { AuthShell } from "@/components/auth/auth-shell";
import { createClient } from "@/lib/supabase/server";
import { getDemoPolicy } from "@/lib/demo/policy";

export default async function RegisterPage() {
  if (getDemoPolicy().enabled) notFound();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) redirect("/onboarding");

  return (
    <AuthShell
      context="Ekiple işletme alanınız güvenli kurulumla başlar."
      description="Yeni şirketler yalnızca yerel kurulum sırasında oluşturulabilir."
      title="Açık kayıt kapalı"
    >
      <div className="mt-8 space-y-4">
        <p className="text-sm leading-6 text-slate-600">
          Şirketinizin ilk yönetici hesabı, kurulum bilgisayarında oluşturulan
          süreli ve tek kullanımlık bağlantıyla açılır. Bu sayfadan yeni şirket
          veya yönetici hesabı oluşturulamaz.
        </p>
        <Link className="primary-button block w-full text-center" href="/login">
          Giriş sayfasına dön
        </Link>
      </div>
    </AuthShell>
  );
}
