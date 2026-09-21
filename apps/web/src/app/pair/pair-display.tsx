"use client";

import type { ApiFailure, ApiSuccess } from "@workforce/contracts";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";

type PairResult = {
  deviceId: string;
  credential: string;
  entryPointName: string;
};

export function PairDisplay() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const value = params.get("token") ?? "";
    queueMicrotask(() => {
      setToken(value);
      if (!value) setMessage("Eşleştirme bağlantısı eksik veya geçersiz.");
    });
  }, []);
  async function pair(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage(null);
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/v1/qr/pair", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        pairingToken: token,
        deviceName: form.get("deviceName"),
      }),
    });
    const body = (await response.json()) as ApiSuccess<PairResult> | ApiFailure;
    setPending(false);
    if (!response.ok || !("data" in body)) {
      setMessage("Bağlantı kullanılmış, geçersiz veya süresi dolmuş.");
      return;
    }
    localStorage.setItem(
      `qr-display-credential:${body.data.deviceId}`,
      body.data.credential,
    );
    window.history.replaceState(null, "", "/pair");
    router.replace(`/display/${body.data.deviceId}`);
  }
  return (
    <form className="mt-6 space-y-4" onSubmit={pair}>
      <label>
        <span className="field-label">Ekran adı</span>
        <input
          className="field-input"
          name="deviceName"
          placeholder="Girişteki tablet"
          required
        />
      </label>
      <button
        className="h-11 w-full rounded-xl bg-[#12372a] text-sm font-semibold text-white disabled:opacity-50"
        disabled={!token || pending}
        type="submit"
      >
        {pending ? "Bağlanıyor…" : "Ekranı bağla"}
      </button>
      {message ? (
        <p className="text-sm text-red-700" role="alert">
          {message}
        </p>
      ) : null}
    </form>
  );
}
