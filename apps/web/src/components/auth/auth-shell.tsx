import { BrandMark } from "@/components/brand/brand-mark";

export function AuthShell({
  children,
  context,
  description,
  title,
  wide = false,
}: {
  children: React.ReactNode;
  context: string;
  description: string;
  title: string;
  wide?: boolean;
}) {
  return (
    <main className="grid min-h-screen min-w-0 bg-canvas lg:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.2fr)]">
      <section className="bg-spruce px-5 py-6 text-white sm:px-8 lg:flex lg:flex-col lg:justify-between lg:p-12">
        <p className="text-sm font-medium text-emerald-100/70">
          İş gücü operasyonları
        </p>
        <div className="mt-3 max-w-xl lg:mt-0">
          <p className="text-xl leading-snug font-semibold tracking-tight sm:text-2xl lg:text-4xl">
            {context}
          </p>
          <p className="mt-3 hidden max-w-lg text-sm leading-6 text-emerald-50/65 sm:block">
            Şubeler, vardiyalar ve devam kayıtları için güvenli, denetlenebilir
            bir çalışma alanı.
          </p>
        </div>
        <p className="hidden text-xs text-emerald-100/50 lg:block">
          Güvenli · Şeffaf · Denetlenebilir
        </p>
      </section>

      <section className="flex min-w-0 items-center justify-center px-4 py-8 sm:p-10">
        <div className={`w-full ${wide ? "max-w-lg" : "max-w-md"}`}>
          <BrandMark tone="dark" />
          <div className="surface-panel mt-6 p-5 sm:p-8">
            <h1 className="text-2xl font-semibold tracking-[-0.03em] text-ink sm:text-3xl">
              {title}
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              {description}
            </p>
            {children}
          </div>
        </div>
      </section>
    </main>
  );
}
