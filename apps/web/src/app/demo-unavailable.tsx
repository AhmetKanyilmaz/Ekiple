"use client";

export default function DemoUnavailable({
  retry,
  demo = true,
}: {
  retry: () => void;
  demo?: boolean;
}) {
  return (
    <main className="flex min-h-[60vh] items-center justify-center bg-canvas px-4 py-12 text-ink">
      <div className="max-w-lg">
        <h1 className="text-2xl font-semibold tracking-tight">
          {demo ? "Demo yenileniyor" : "Sayfa şu anda yüklenemiyor"}
        </h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          {demo
            ? "Paylaşılan demo ortamı geçici olarak kullanılamıyor. Kısa bir süre sonra tekrar deneyin. Sıfırlama sonrası yeniden giriş yapmanız gerekebilir."
            : "Bağlantınızı kontrol edip tekrar deneyin."}
        </p>
        <button className="primary-button mt-6" onClick={retry} type="button">
          Tekrar dene
        </button>
      </div>
    </main>
  );
}
