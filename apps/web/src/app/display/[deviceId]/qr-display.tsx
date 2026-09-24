"use client";

import type { ApiFailure, ApiSuccess } from "@workforce/contracts";
import * as QRCode from "qrcode";
import { useEffect, useRef, useState } from "react";

import { BrandMark } from "@/components/brand/brand-mark";

type Challenge = {
  token: string;
  expiresAt: string;
  entryPointName: string;
  branchName: string;
  serverTime: string;
};

export function QrDisplay({ deviceId }: { deviceId: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [status, setStatus] = useState<
    "loading" | "online" | "offline" | "revoked"
  >("loading");
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    let stopped = false;
    let timeout: ReturnType<typeof setTimeout>;
    const credential = localStorage.getItem(
      `qr-display-credential:${deviceId}`,
    );
    if (!deviceId || !credential) {
      queueMicrotask(() => setStatus("revoked"));
      return;
    }
    async function load() {
      try {
        const response = await fetch("/api/v1/qr/display/challenge", {
          method: "POST",
          headers: { authorization: `Display ${credential}` },
          cache: "no-store",
        });
        const body = (await response.json()) as
          ApiSuccess<Challenge> | ApiFailure;
        if (!response.ok || !("data" in body)) {
          if (response.status === 401) {
            setStatus("revoked");
            setChallenge(null);
            return;
          }
          throw new Error("challenge unavailable");
        }
        if (stopped) return;
        setChallenge(body.data);
        setStatus("online");
        const wait = Math.max(
          1_000,
          new Date(body.data.expiresAt).getTime() - Date.now() + 150,
        );
        timeout = setTimeout(load, wait);
      } catch {
        if (stopped) return;
        setStatus("offline");
        setChallenge((current) =>
          current && new Date(current.expiresAt).getTime() > Date.now()
            ? current
            : null,
        );
        timeout = setTimeout(load, 5_000);
      }
    }
    void load();
    return () => {
      stopped = true;
      clearTimeout(timeout);
    };
  }, [deviceId]);

  useEffect(() => {
    if (!challenge || !canvas.current) return;
    void QRCode.toCanvas(canvas.current, challenge.token, {
      width: 360,
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#12372a", light: "#ffffff" },
    });
  }, [challenge]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (!challenge) {
        setSeconds(0);
        return;
      }
      const remaining = Math.max(
        0,
        Math.ceil(
          (new Date(challenge.expiresAt).getTime() - Date.now()) / 1_000,
        ),
      );
      setSeconds(remaining);
      if (remaining === 0 && status !== "online") setChallenge(null);
    }, 500);
    return () => clearInterval(timer);
  }, [challenge, status]);

  return (
    <main className="grid min-h-screen place-items-center bg-canvas p-4 text-center text-ink sm:p-6">
      <section className="surface-panel w-full max-w-2xl p-6 sm:p-10">
        <BrandMark tone="dark" />
        {challenge ? (
          <>
            <p className="mt-6 text-sm font-semibold tracking-[0.18em] text-emerald-700 uppercase">
              {challenge.branchName}
            </p>
            <h1 className="mt-2 text-3xl font-semibold">
              {challenge.entryPointName}
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              İşe giriş veya çıkış için mobil uygulamadan okutun.
            </p>
            <div className="mx-auto mt-7 w-fit max-w-full rounded-xl border border-line bg-white p-3">
              <canvas
                aria-label="Canlı devam QR kodu"
                className="h-auto max-w-full"
                ref={canvas}
              />
            </div>
            <div
              aria-label={`${seconds} saniye sonra yenilenecek`}
              className="mx-auto mt-6 h-2 max-w-sm overflow-hidden rounded-full bg-slate-100"
            >
              <div
                className="h-full origin-left bg-signal motion-safe:transition-transform motion-safe:duration-500"
                style={{ transform: `scaleX(${seconds / 60})` }}
              />
            </div>
            <p className="mt-2 text-sm font-medium text-slate-600">
              {seconds} saniye sonra yenilenecek
            </p>
          </>
        ) : (
          <>
            <h1 className="mt-7 text-2xl font-semibold">
              {status === "revoked"
                ? "Ekran bağlantısı bulunamadı"
                : status === "offline"
                  ? "Bağlantı bekleniyor"
                  : "QR hazırlanıyor"}
            </h1>
            <p className="mt-3 text-sm leading-6 text-slate-500">
              {status === "revoked"
                ? "Yönetim panelinden bu cihaz için yeni bir tek kullanımlık bağlantı oluşturun."
                : "Bu ekran çevrim içi olmadan geçerli QR göstermez. İnternet bağlantısını kontrol edin."}
            </p>
          </>
        )}
        <p
          className={`mt-7 inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${status === "online" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}
        >
          <span
            className={`size-2 rounded-full ${status === "online" ? "bg-emerald-500" : "bg-amber-500"}`}
          />
          {status === "online" ? "Çevrim içi" : "Bağlantı yok"}
        </p>
      </section>
    </main>
  );
}
