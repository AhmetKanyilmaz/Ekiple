import { notFound, redirect } from "next/navigation";

import { AuthShell } from "@/components/auth/auth-shell";
import { createClient } from "@/lib/supabase/server";
import { getDemoPolicy } from "@/lib/demo/policy";

import { RegisterForm } from "./register-form";

export default async function RegisterPage({
  searchParams,
}: PageProps<"/register">) {
  if (getDemoPolicy().enabled) notFound();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) redirect("/onboarding");

  const params = await searchParams;

  return (
    <AuthShell
      context="Şirketinizi birkaç adımda çalışmaya hazır hale getirin."
      description="Kendi e-posta adresinizle işletme sahibi hesabınızı açın."
      title="Şirket hesabı oluşturun"
      wide
    >
      <RegisterForm confirmationError={params.error === "confirmation"} />
    </AuthShell>
  );
}
