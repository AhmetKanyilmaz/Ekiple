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
    <main className="grid min-h-screen min-w-0 bg-canvas text-ink lg:grid-cols-[minmax(280px,1fr)_minmax(0,1fr)]">
      <section className="hidden border-r border-line bg-surface lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        <BrandMark />
        <div className="max-w-xl py-12">
          <p className="max-w-sm text-4xl leading-tight font-semibold tracking-[-0.04em] xl:text-5xl">
            {context}
          </p>
          <p className="mt-6 max-w-sm text-base leading-7 text-muted">
            Ekibinizin iş gününü bir araya getirin. Vardiyalar, izinler ve
            çalışma saatleri tek yerde.
          </p>
          <div className="mt-10 space-y-4 border-t border-line pt-6 text-sm text-muted">
            <p className="flex items-center gap-3">
              <span className="size-2 rounded-full bg-brand" />
              Şubelerinizle bağlantıda kalın
            </p>
            <p className="flex items-center gap-3">
              <span className="size-2 rounded-full bg-cyan" />
              Günün çalışma durumunu görün
            </p>
          </div>
        </div>
        <p className="text-xs text-muted">
          Ekiple — iş gününüzün ortak noktası.
        </p>
      </section>

      <section className="flex min-w-0 items-center justify-center px-4 py-8 sm:p-10">
        <div className={`w-full ${wide ? "max-w-lg" : "max-w-md"}`}>
          <div className="lg:hidden">
            <BrandMark />
          </div>
          <div className="surface-panel mt-6 p-5 sm:p-8 lg:mt-0">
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
