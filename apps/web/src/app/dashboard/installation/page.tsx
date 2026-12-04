import { redirect } from "next/navigation";

import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { getInstallationManifest } from "@/lib/installation/manifest";

import { ConnectionQr } from "./connection-qr";

export default async function InstallationPage() {
  const { authorizationContext } = await loadAuthorizationRequest();
  if (authorizationContext.membership.role !== "OWNER") redirect("/dashboard");

  const manifest = getInstallationManifest();
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <header className="mb-8 max-w-2xl">
        <p className="text-sm font-medium text-accent">Mobil uygulama</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink">
          Sunucu bağlantısı
        </h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          Çalışanların Ekiple uygulamasını bu işletmenin sunucusuna bağlaması
          için QR kodunu paylaşın. Kod yalnızca herkese açık bağlantı
          bilgilerini taşır.
        </p>
      </header>
      <ConnectionQr manifest={manifest} />
    </main>
  );
}
