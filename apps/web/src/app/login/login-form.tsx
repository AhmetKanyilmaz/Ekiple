"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState, type FormEvent } from "react";

import { createClient } from "@/lib/supabase/client";

export function LoginForm() {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");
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
    <form className="mt-8 space-y-5" method="post" onSubmit={handleSubmit}>
      <div>
        <label className="text-sm font-medium text-slate-800" htmlFor="email">
          E-posta adresi
        </label>
        <input
          autoComplete="email"
          className="mt-2 h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-slate-950 outline-none transition focus:border-sky-600 focus:ring-4 focus:ring-sky-100"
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
        <input
          autoComplete="current-password"
          className="mt-2 h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-slate-950 outline-none transition focus:border-sky-600 focus:ring-4 focus:ring-sky-100"
          id="password"
          minLength={10}
          name="password"
          required
          type="password"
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
        className="h-12 w-full rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={isSubmitting}
        type="submit"
      >
        {isSubmitting ? "Giriş yapılıyor…" : "Giriş yap"}
      </button>

      <p className="text-center text-sm text-slate-600">
        Yeni bir işletme misiniz?{" "}
        <Link
          className="font-semibold text-emerald-800 hover:underline"
          href="/register"
        >
          Şirket hesabı oluşturun
        </Link>
      </p>
    </form>
  );
}
