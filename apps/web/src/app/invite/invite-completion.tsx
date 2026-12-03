"use client";

import { FormEvent, useEffect, useState } from "react";

import { createClient } from "@/lib/supabase/client";
import { PasswordInput } from "@/components/ui/password-input";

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
        className="primary-button w-full"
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
    <div>
      <label
        htmlFor={name}
        className="mb-1.5 block text-sm font-medium text-slate-700"
      >
        {label}
      </label>
      <PasswordInput
        id={name}
        autoComplete="new-password"
        className="field-input"
        minLength={10}
        name={name}
        required
      />
    </div>
  );
}
