import { notFound } from "next/navigation";

import { AuthShell } from "@/components/auth/auth-shell";

import { SetupForm } from "./setup-form";

export const metadata = {
  robots: { index: false, follow: false },
};

export default async function InstallationSetupPage({
  params,
  searchParams,
}: PageProps<"/setup/[token]">) {
  const [{ token }, query] = await Promise.all([params, searchParams]);
  const purpose = query.purpose === "recovery" ? "recovery" : "initial";
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) notFound();

  const recovery = purpose === "recovery";
  return (
    <>
      <meta name="referrer" content="no-referrer" />
      <AuthShell
        context={
          recovery
            ? "Şirket yönetici erişiminizi güvenle yenileyin."
            : "Ekiple işletme alanınızı güvenli kurulumla başlatın."
        }
        description={
          recovery
            ? "Mevcut işletmenize yeni bir sahip hesabı bağlayın. Verileriniz korunur."
            : "İlk yönetici hesabınızı oluşturun. Bu bağlantı kısa süreli ve tek kullanımlıktır."
        }
        title={
          recovery
            ? "Yönetici erişimini kurtarın"
            : "Şirket hesabınızı oluşturun"
        }
        wide
      >
        <SetupForm purpose={purpose} token={token} />
      </AuthShell>
    </>
  );
}
