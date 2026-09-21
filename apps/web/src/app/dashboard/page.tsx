import Link from "next/link";

import { loadAuthorizationContext } from "@/lib/auth/authorization-context";

export default async function DashboardPage() {
  const context = await loadAuthorizationContext();
  const isAdmin = context.membership.role !== "EMPLOYEE";

  return (
    <div>
      <div className="mb-6">
        <p className="text-sm font-semibold text-emerald-700">YÖNETİM ALANI</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">
          Genel bakış
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
          İşletmenizin personel yapısını ve günlük operasyonunu tek yerden
          yönetin.
        </p>
      </div>

      {isAdmin ? (
        <div className="grid gap-4 md:grid-cols-2">
          <QuickLink
            description="Çalışma konumlarını oluşturun, düzenleyin ve gerektiğinde pasife alın."
            href="/dashboard/branches"
            label="Şubeleri yönet"
          />
          <QuickLink
            description="Çalışan profillerini, atamaları ve davet durumlarını yönetin."
            href="/dashboard/employees"
            label="Çalışanları yönet"
          />
        </div>
      ) : (
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="font-semibold">Çalışan hesabınız hazır</h2>
          <p className="mt-2 text-sm text-slate-600">
            Vardiya ve devam işlemleri mobil uygulamadan kullanılacaktır.
          </p>
        </section>
      )}
    </div>
  );
}

function QuickLink({
  href,
  label,
  description,
}: {
  href: string;
  label: string;
  description: string;
}) {
  return (
    <Link
      className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md"
      href={href}
    >
      <h2 className="font-semibold text-slate-900 group-hover:text-emerald-800">
        {label}
      </h2>
      <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
      <span className="mt-5 inline-block text-sm font-semibold text-emerald-700">
        Aç →
      </span>
    </Link>
  );
}
