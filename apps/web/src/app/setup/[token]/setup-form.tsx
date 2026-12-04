"use client";

import { installationBootstrapSchema } from "@workforce/contracts";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { PasswordInput } from "@/components/ui/password-input";

export function SetupForm({
  token,
  purpose,
}: {
  token: string;
  purpose: "initial" | "recovery";
}) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    const form = new FormData(event.currentTarget);
    const parsed = installationBootstrapSchema.safeParse({
      token,
      organizationName: form.get("organizationName"),
      fullName: form.get("fullName"),
      email: form.get("email"),
      password: form.get("password"),
      passwordConfirmation: form.get("passwordConfirmation"),
    });

    if (!parsed.success) {
      setMessage(
        "Bilgileri kontrol edin. Parolanız güçlü olmalı ve iki alanda aynı yazılmalı.",
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch(
        `/api/v1/installation/${purpose === "initial" ? "bootstrap" : "recovery"}`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(parsed.data),
        },
      );

      if (!response.ok) {
        setMessage(
          "Kurulum bağlantısı geçersiz, süresi dolmuş veya kullanılmış olabilir. Yeni bağlantı için bu kurulumu yöneten kişiye başvurun.",
        );
        setIsSubmitting(false);
        return;
      }

      router.replace("/login");
      router.refresh();
    } catch {
      setMessage(
        "Bağlantı kurulamadı. İnternetinizi kontrol edip tekrar deneyin.",
      );
      setIsSubmitting(false);
    }
  }

  return (
    <form className="mt-8 space-y-4" onSubmit={handleSubmit}>
      <TextField
        autoComplete="organization"
        label="Şirket adı"
        name="organizationName"
      />
      <TextField
        autoComplete="name"
        label="Adınız ve soyadınız"
        name="fullName"
      />
      <TextField
        autoComplete="email"
        label="E-posta adresiniz"
        name="email"
        type="email"
      />
      <TextField
        autoComplete="new-password"
        label="Parola"
        name="password"
        type="password"
      />
      <TextField
        autoComplete="new-password"
        label="Parola (tekrar)"
        name="passwordConfirmation"
        type="password"
      />

      {message ? (
        <p
          aria-live="polite"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          role="status"
        >
          {message}
        </p>
      ) : null}

      <button
        className="primary-button w-full"
        disabled={isSubmitting}
        type="submit"
      >
        {isSubmitting ? "Hesap hazırlanıyor…" : "Şirket hesabınızı oluşturun"}
      </button>
    </form>
  );
}

function TextField({
  label,
  name,
  type = "text",
  autoComplete,
}: {
  label: string;
  name: string;
  type?: string;
  autoComplete: string;
}) {
  return (
    <div>
      <label className="text-sm font-medium text-slate-800" htmlFor={name}>
        {label}
      </label>
      {type === "password" ? (
        <PasswordInput
          autoComplete={autoComplete}
          containerClassName="mt-2"
          id={name}
          name={name}
          required
        />
      ) : (
        <input
          autoComplete={autoComplete}
          className="field-input mt-2"
          id={name}
          name={name}
          required
          type={type}
        />
      )}
    </div>
  );
}
