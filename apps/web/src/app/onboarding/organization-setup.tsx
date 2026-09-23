"use client";

import { createOwnerOrganizationSchema } from "@workforce/contracts";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

export function OrganizationSetup({
  defaultOrganizationName,
  autoStart,
}: {
  defaultOrganizationName: string;
  autoStart: boolean;
}) {
  const router = useRouter();
  const startedAutomatically = useRef(false);
  const [organizationName, setOrganizationName] = useState(
    defaultOrganizationName,
  );
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const createOrganization = useCallback(
    async (name: string) => {
      const parsed = createOwnerOrganizationSchema.safeParse({
        organizationName: name,
      });
      if (!parsed.success) {
        setMessage("Şirket adı 2 ile 120 karakter arasında olmalıdır.");
        return;
      }

      setPending(true);
      setMessage(null);
      const response = await fetch("/api/v1/organizations/bootstrap", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      if (response.ok || response.status === 409) {
        router.replace("/dashboard");
        router.refresh();
        return;
      }

      setPending(false);
      setMessage(
        response.status === 403
          ? "Şirket hesabı için e-posta adresinizi doğrulamanız gerekiyor."
          : "Şirket çalışma alanı hazırlanamadı. Lütfen yeniden deneyin.",
      );
    },
    [router],
  );

  useEffect(() => {
    if (autoStart && defaultOrganizationName && !startedAutomatically.current) {
      startedAutomatically.current = true;
      void createOrganization(defaultOrganizationName);
    }
  }, [autoStart, createOrganization, defaultOrganizationName]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void createOrganization(organizationName);
  }

  return (
    <form className="mt-7 space-y-5" onSubmit={handleSubmit}>
      <label className="block">
        <span className="text-sm font-medium text-slate-800">Şirket adı</span>
        <input
          autoComplete="organization"
          className="mt-2 h-12 w-full rounded-xl border border-slate-300 px-4 outline-none transition focus:border-emerald-700 focus:ring-4 focus:ring-emerald-100"
          disabled={pending}
          maxLength={120}
          minLength={2}
          onChange={(event) => setOrganizationName(event.target.value)}
          required
          value={organizationName}
        />
      </label>

      {message ? (
        <p
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          role="alert"
        >
          {message}
        </p>
      ) : null}

      <button
        className="h-12 w-full rounded-xl bg-[#12372a] px-5 text-sm font-semibold text-white disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? "Çalışma alanı hazırlanıyor…" : "Şirketimi oluştur"}
      </button>
    </form>
  );
}
