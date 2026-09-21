"use client";

import { FormEvent, useEffect, useState } from "react";

import { createClient } from "@/lib/supabase/client";

export function InviteCompletion() {
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    void supabase.auth.getSession().then(({ data }) => {
      setReady(Boolean(data.session));
      if (!data.session) {
        setMessage(
          "Davet bağlantısı geçersiz veya süresi dolmuş. Yöneticinizden yeni bir davet isteyin.",
        );
      }
    });
  }, []);

  async function complete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage(null);
    const data = new FormData(event.currentTarget);
    const password = String(data.get("password") ?? "");
    const confirmation = String(data.get("confirmation") ?? "");

    if (password !== confirmation) {
      setPending(false);
      setMessage("Şifreler birbiriyle eşleşmiyor.");
      return;
    }

    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password });
    setPending(false);
    if (error) {
      setMessage(
        "Şifre kaydedilemedi. En az 10 karakter ve güçlü bir şifre kullanın.",
      );
      return;
    }

    setMessage(
      "Hesabınız aktifleştirildi. Mobil uygulamadan giriş yapabilirsiniz.",
    );
  }

  return (
    <form className="mt-6 space-y-4" onSubmit={complete}>
      <PasswordField label="Yeni şifre" name="password" />
      <PasswordField label="Yeni şifre (tekrar)" name="confirmation" />
      <button
        className="h-11 w-full rounded-xl bg-[#12372a] px-5 text-sm font-semibold text-white disabled:opacity-50"
        disabled={!ready || pending}
        type="submit"
      >
        {pending ? "Kaydediliyor…" : "Hesabı aktifleştir"}
      </button>
      {message ? (
        <p className="text-sm leading-5 text-slate-600" role="status">
          {message}
        </p>
      ) : null}
    </form>
  );
}

function PasswordField({ label, name }: { label: string; name: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
      </span>
      <input
        autoComplete="new-password"
        className="h-11 w-full rounded-xl border border-slate-300 px-3 outline-none focus:border-emerald-600"
        minLength={10}
        name={name}
        required
        type="password"
      />
    </label>
  );
}
