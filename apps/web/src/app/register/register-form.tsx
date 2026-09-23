"use client";

import { ownerSignUpSchema } from "@workforce/contracts";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { createClient } from "@/lib/supabase/client";

export function RegisterForm({ confirmationError = false }) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(
    confirmationError
      ? "Doğrulama bağlantısı geçersiz veya süresi dolmuş. Yeniden kayıt olmayı deneyin."
      : null,
  );
  const [isSuccess, setIsSuccess] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setMessage(null);
    setIsSuccess(false);

    const form = new FormData(event.currentTarget);
    const parsed = ownerSignUpSchema.safeParse({
      organizationName: form.get("organizationName"),
      fullName: form.get("fullName"),
      email: form.get("email"),
      password: form.get("password"),
      passwordConfirmation: form.get("passwordConfirmation"),
    });

    if (!parsed.success) {
      setMessage(
        "Bilgileri kontrol edin. Parola en az 10 karakter; büyük-küçük harf, rakam ve sembol içermelidir.",
      );
      setIsSubmitting(false);
      return;
    }

    const supabase = createClient();
    const callbackUrl = new URL("/auth/callback", window.location.origin);
    callbackUrl.searchParams.set("next", "/onboarding?create=1");

    const { data, error } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        emailRedirectTo: callbackUrl.toString(),
        data: {
          display_name: parsed.data.fullName,
          pending_organization_name: parsed.data.organizationName,
        },
      },
    });

    if (error) {
      setMessage(
        "Hesap oluşturulamadı. Bilgileri kontrol edip biraz sonra yeniden deneyin.",
      );
      setIsSubmitting(false);
      return;
    }

    if (!data.session) {
      setIsSuccess(true);
      setMessage(
        "Doğrulama bağlantısını e-posta adresinize gönderdik. Bağlantıya tıkladığınızda şirket hesabınız hazırlanacak.",
      );
      setIsSubmitting(false);
      return;
    }

    const bootstrapResponse = await fetch("/api/v1/organizations/bootstrap", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        organizationName: parsed.data.organizationName,
      }),
    });

    if (!bootstrapResponse.ok) {
      setMessage(
        "Oturum açıldı ancak şirket çalışma alanı hazırlanamadı. Tekrar giriş yaparak kuruluma devam edin.",
      );
      setIsSubmitting(false);
      return;
    }

    router.replace("/dashboard");
    router.refresh();
  }

  return (
    <form className="mt-8 space-y-4" onSubmit={handleSubmit}>
      <TextField
        autoComplete="organization"
        label="Şirket adı"
        name="organizationName"
        placeholder="Örnek İşletme"
      />
      <TextField
        autoComplete="name"
        label="Adınız ve soyadınız"
        name="fullName"
        placeholder="Ayşe Yılmaz"
      />
      <TextField
        autoComplete="email"
        label="E-posta adresiniz"
        name="email"
        placeholder="sahip@isletme.com"
        type="email"
      />
      <TextField
        autoComplete="new-password"
        label="Parola"
        minLength={10}
        name="password"
        type="password"
      />
      <TextField
        autoComplete="new-password"
        label="Parola (tekrar)"
        minLength={10}
        name="passwordConfirmation"
        type="password"
      />

      {message ? (
        <p
          aria-live="polite"
          className={`rounded-xl border px-4 py-3 text-sm ${
            isSuccess
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
          role="status"
        >
          {message}
        </p>
      ) : null}

      <button
        className="h-12 w-full rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={isSubmitting || isSuccess}
        type="submit"
      >
        {isSubmitting ? "Hesap oluşturuluyor…" : "Şirket hesabı oluştur"}
      </button>

      <p className="text-center text-sm text-slate-600">
        Zaten hesabınız var mı?{" "}
        <Link
          className="font-semibold text-emerald-800 hover:underline"
          href="/login"
        >
          Giriş yapın
        </Link>
      </p>
    </form>
  );
}

function TextField({
  label,
  name,
  type = "text",
  ...inputProps
}: {
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
  minLength?: number;
  placeholder?: string;
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-slate-800">{label}</span>
      <input
        className="mt-2 h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-slate-950 outline-none transition focus:border-emerald-700 focus:ring-4 focus:ring-emerald-100"
        name={name}
        required
        type={type}
        {...inputProps}
      />
    </label>
  );
}
