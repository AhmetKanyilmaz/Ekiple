import { redirect } from "next/navigation";

import { LoginForm } from "./login-form";
import { createClient } from "@/lib/supabase/server";

export default async function LoginPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    redirect("/dashboard");
  }

  return (
    <main className="grid min-h-screen bg-slate-100 lg:grid-cols-[1.1fr_0.9fr]">
      <section className="hidden bg-slate-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <p className="text-sm font-semibold tracking-[0.18em] text-sky-300 uppercase">
          Çalışan Yönetimi
        </p>
        <div className="max-w-xl">
          <p className="text-sm font-medium text-slate-400">
            İşletmeniz tek yerde
          </p>
          <h1 className="mt-4 text-5xl leading-tight font-semibold tracking-tight">
            Ekibinizi ve çalışma düzeninizi güvenle yönetin.
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-8 text-slate-300">
            Şubeler, vardiyalar ve devam kayıtları için sade bir çalışma alanı.
          </p>
        </div>
        <p className="text-sm text-slate-500">
          Güvenli, şeffaf ve denetlenebilir.
        </p>
      </section>

      <section className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-200/60 sm:p-10">
          <div className="lg:hidden">
            <p className="text-sm font-semibold tracking-[0.18em] text-sky-700 uppercase">
              Çalışan Yönetimi
            </p>
          </div>
          <h2 className="mt-6 text-3xl font-semibold tracking-tight text-slate-950 lg:mt-0">
            Hoş geldiniz
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Yönetim alanınıza erişmek için hesabınızla giriş yapın.
          </p>

          <LoginForm />

          <p className="mt-8 text-xs leading-5 text-slate-500">
            İşletme sahibi kendi hesabını açabilir; çalışan hesapları yönetim
            panelinden tek kullanımlık QR ile oluşturulur.
          </p>
        </div>
      </section>
    </main>
  );
}
