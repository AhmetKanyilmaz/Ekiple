"use client";

import type { InstallationManifestV1 } from "@workforce/contracts";
import QRCode from "qrcode";
import { useEffect, useState } from "react";

export function ConnectionQr({
  manifest,
}: {
  manifest: InstallationManifestV1;
}) {
  const [image, setImage] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const payload = `EKIPLE-CONNECTION:${JSON.stringify(manifest)}`;

  useEffect(() => {
    let active = true;
    void QRCode.toDataURL(payload, {
      errorCorrectionLevel: "M",
      margin: 2,
      width: 280,
    }).then(
      (value) => {
        if (active) setImage(value);
      },
      () => {
        if (active)
          setMessage(
            "Bağlantı QR kodu hazırlanamadı. Elle bağlantı bilgilerini kullanın.",
          );
      },
    );
    return () => {
      active = false;
    };
  }, [payload]);

  async function copyPayload() {
    try {
      await navigator.clipboard.writeText(payload);
      setMessage("Bağlantı metni kopyalandı.");
    } catch {
      setMessage("Kopyalama desteklenmiyor. Aşağıdaki adresleri elle girin.");
    }
  }

  return (
    <section className="grid gap-8 lg:grid-cols-[320px_minmax(0,1fr)]">
      <div className="flex flex-col items-center rounded-2xl border border-line bg-white p-5 text-center">
        {image ? (
          // The generated image contains only the validated public installation manifest.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            alt={`${manifest.installationName} mobil bağlantı QR kodu`}
            className="size-[280px] max-w-full"
            height={280}
            src={image}
            width={280}
          />
        ) : (
          <div
            aria-label="QR kodu hazırlanıyor"
            className="size-[280px] max-w-full animate-pulse rounded-xl bg-slate-100"
          />
        )}
        <p className="mt-4 max-w-xs text-sm leading-6 text-slate-600">
          Ekiple mobil uygulamasında bağlantı ekranını açıp bu kodu okutun.
        </p>
        <button
          className="secondary-button mt-4 w-full"
          onClick={copyPayload}
          type="button"
        >
          Bağlantı QR metnini kopyala
        </button>
      </div>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-xl font-semibold text-ink">
            Elle bağlantı bilgileri
          </h2>
          <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-medium text-accent">
            {manifest.apiOrigin.startsWith("https:")
              ? "Güvenli HTTPS"
              : "Yerel ağ · aynı Wi-Fi"}
          </span>
        </div>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          QR okuyamıyorsanız uygulamada sunucu adresini elle girin. Publishable
          anahtar cihaz bağlantısı içindir; gizli sunucu anahtarları burada
          gösterilmez.
        </p>
        <dl className="mt-6 divide-y divide-line border-y border-line">
          <ConnectionValue label="Kurulum" value={manifest.installationName} />
          <ConnectionValue
            label="Web / API adresi"
            value={manifest.apiOrigin}
          />
          <ConnectionValue
            label="Supabase adresi"
            value={manifest.supabaseOrigin}
          />
          <ConnectionValue
            label="Publishable anahtar"
            value={manifest.publishableKey}
          />
          <ConnectionValue
            label="Sunucu sürümü"
            value={manifest.serverVersion}
          />
        </dl>
      </div>
      <p
        aria-live="polite"
        className="text-sm text-accent lg:col-start-2"
        role="status"
      >
        {message}
      </p>
    </section>
  );
}

function ConnectionValue({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-4">
      <dt className="text-sm font-medium text-slate-600">{label}</dt>
      <dd className="min-w-0 break-all font-mono text-sm text-ink">{value}</dd>
    </div>
  );
}
