import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

import { RegisterForm } from "./register-form";

export default async function RegisterPage({
  searchParams,
}: PageProps<"/register">) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) redirect("/onboarding");

  const params = await searchParams;

  return (
    <main className="grid min-h-screen bg-slate-100 lg:grid-cols-[1.05fr_0.95fr]">
      <section className="hidden bg-[#12372a] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <p className="text-sm font-semibold tracking-[0.18em] text-emerald-200 uppercase">
          Çalışan Yönetimi
        </p>
        <div className="max-w-xl">
          <p className="text-sm font-medium text-emerald-200">İlk kurulum</p>
          <h1 className="mt-4 text-5xl leading-tight font-semibold tracking-tight">
            Şirketinizi birkaç adımda çalışmaya hazır hale getirin.
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-8 text-emerald-50/80">
            Bu hesap işletme sahibi yetkisine sahip olur. Çalışanlarınızı daha
            sonra tek kullanımlık QR kodlarıyla ekleyebilirsiniz.
          </p>
        </div>
        <p className="text-sm text-emerald-100/60">
          Bir şirket hesabı · Bir doğrulanmış sahip
        </p>
      </section>

      <section className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-200/60 sm:p-10">
          <h2 className="text-3xl font-semibold tracking-tight text-slate-950">
            Şirket hesabı oluşturun
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Kendi e-posta adresinizle işletme sahibi hesabınızı açın.
          </p>
          <RegisterForm confirmationError={params.error === "confirmation"} />
        </div>
      </section>
    </main>
  );
}
