import { redirect } from "next/navigation";

import { AuthShell } from "@/components/auth/auth-shell";

import { LoginForm } from "./login-form";
import { createClient } from "@/lib/supabase/server";
import { getDemoPolicy } from "@/lib/demo/policy";

export default async function LoginPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    redirect("/dashboard");
  }

  return (
    <AuthShell
      context="Ekibinizi ve çalışma düzeninizi tek yerden yönetin."
      description="Yönetim alanınıza erişmek için hesabınızla giriş yapın."
      title="Hoş geldiniz"
    >
      <LoginForm
        demoCredentials={
          getDemoPolicy().enabled && process.env.DEMO_LOGIN_PASSWORD
            ? {
                email: "owner@workforce-demo.invalid",
                password: process.env.DEMO_LOGIN_PASSWORD,
              }
            : undefined
        }
      />
      <p className="mt-6 text-xs leading-5 text-slate-500">
        İşletme sahibi kendi hesabını açabilir; çalışan hesapları yönetim
        panelinden tek kullanımlık QR ile oluşturulur.
      </p>
    </AuthShell>
  );
}
