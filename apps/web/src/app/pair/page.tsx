import { PairDisplay } from "./pair-display";

export default function PairPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-[#f4f6f8] px-5">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">
        <p className="text-sm font-semibold text-emerald-700">QR EKRANI</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Bu ekranı bağla
        </h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          Bu cihaz çevrim içi kaldığı sürece çalışan giriş ve çıkış QR kodunu
          gösterecek.
        </p>
        <PairDisplay />
      </section>
    </main>
  );
}
