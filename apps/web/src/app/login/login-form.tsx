"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState, type FormEvent } from "react";

import { createClient } from "@/lib/supabase/client";
import { PasswordInput } from "@/components/ui/password-input";

export function LoginForm({
  demoCredentials,
}: {
  demoCredentials?: { email: string; password: string };
}) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    await signIn(email, password);
  }

  async function signIn(email: string, password: string) {
    setIsSubmitting(true);
    setErrorMessage(null);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setErrorMessage("E-posta adresi veya parola hatalı.");
      setIsSubmitting(false);
      return;
    }

    const sessionResponse = await fetch("/api/v1/session", {
      cache: "no-store",
    });

    if (!sessionResponse.ok) {
      const problem = (await sessionResponse.json()) as {
        error?: { code?: string };
      };

      if (problem.error?.code === "MEMBERSHIP_NOT_FOUND") {
        router.replace("/onboarding");
        router.refresh();
        return;
      }

      await supabase.auth.signOut();
      setErrorMessage(
        "Hesabınızın işletme erişimi aktif değil. Yöneticinizle görüşün.",
      );
      setIsSubmitting(false);
      return;
    }

    router.replace("/dashboard");
    router.refresh();
  }

  return (
    <form className="mt-7 space-y-5" method="post" onSubmit={handleSubmit}>
      <div>
        <label className="text-sm font-medium text-slate-800" htmlFor="email">
          E-posta adresi
        </label>
        <input
          autoComplete="email"
          className="field-input mt-2"
          id="email"
          name="email"
          placeholder="ornek@isletme.com"
          required
          type="email"
        />
      </div>

      <div>
        <label
          className="text-sm font-medium text-slate-800"
          htmlFor="password"
        >
          Parola
        </label>
        <PasswordInput
          autoComplete="current-password"
          containerClassName="mt-2"
          id="password"
          minLength={10}
          name="password"
          required
        />
      </div>

      {errorMessage ? (
        <p
          aria-live="polite"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          role="alert"
        >
          {errorMessage}
        </p>
      ) : null}

      <button
        className="primary-button w-full"
        disabled={isSubmitting}
        type="submit"
      >
        {isSubmitting ? "Giriş yapılıyor…" : "Giriş yap"}
      </button>

      {demoCredentials ? (
        <button
          type="button"
          className="secondary-button w-full"
          disabled={isSubmitting}
          onClick={() =>
            void signIn(demoCredentials.email, demoCredentials.password)
          }
        >
          Demo verilerle giriş yap
        </button>
      ) : null}

      <p className="text-center text-sm text-slate-600">
        Yeni bir işletme misiniz?{" "}
        <Link
          className="font-semibold text-accent hover:underline"
          href="/register"
        >
          Şirket hesabı oluşturun
        </Link>
      </p>
    </form>
  );
}
