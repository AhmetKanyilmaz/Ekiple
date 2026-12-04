"use client";

import {
  createContext,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import DemoUnavailable from "@/app/demo-unavailable";

export const DemoModeContext = createContext<boolean | undefined>(undefined);
type DemoStatus = {
  enabled: boolean;
  shared: boolean;
  resetsAt: string | null;
};

async function fetchDemoStatus(
  signal: AbortSignal,
  enabled?: boolean,
): Promise<DemoStatus> {
  const response = await fetch("/api/v1/demo/status", {
    cache: "no-store",
    signal,
  });
  if (!response.ok) throw new Error("Unavailable");
  const value: unknown = await response.json();
  if (
    !value ||
    typeof value !== "object" ||
    !("enabled" in value) ||
    typeof value.enabled !== "boolean" ||
    !("shared" in value) ||
    value.shared !== value.enabled ||
    !("resetsAt" in value) ||
    (value.enabled
      ? typeof value.resetsAt !== "string" ||
        !Number.isFinite(Date.parse(value.resetsAt))
      : value.resetsAt !== null) ||
    (enabled === true && !value.enabled)
  ) {
    throw new Error("Unavailable");
  }
  return value as DemoStatus;
}

// The server supplies the mode so a failed status request never enables demo UI
// in an ordinary installation. An unknown mode is used only by global-error.
export function useDemoStatus(enabled?: boolean) {
  const [status, setStatus] = useState<DemoStatus | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const request = useRef<AbortController | null>(null);

  const refresh = useCallback(() => {
    if (enabled === false) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const timeout = setTimeout(() => controller.abort(), 10_000);
    return fetchDemoStatus(controller.signal, enabled)
      .then(
        (value) => {
          if (request.current !== controller) return;
          setStatus(value);
          setUnavailable(false);
        },
        () => {
          if (request.current === controller) setUnavailable(true);
        },
      )
      .finally(() => clearTimeout(timeout));
  }, [enabled]);

  useEffect(() => {
    if (enabled === false) return;
    void refresh();
    const interval = setInterval(() => void refresh(), 60_000);
    return () => {
      clearInterval(interval);
      const active = request.current;
      request.current = null;
      active?.abort();
    };
  }, [enabled, refresh]);

  return { status, unavailable, refresh };
}

export function DemoBanner({ resetsAt }: { resetsAt: string | null }) {
  return (
    <section
      aria-label="Paylaşılan demo bilgisi"
      role="status"
      className="border-b border-line bg-brand-soft px-4 py-3 text-sm leading-6 text-ink sm:px-6"
    >
      <div className="mx-auto flex max-w-screen-2xl flex-col gap-2 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
        <div className="max-w-[76ch]">
          <p className="font-semibold">Paylaşılan demo</p>
          <p>
            Bu hesabı başkaları da kullanır. Veriler sentetiktir; değişiklikler
            geçicidir ve saatte bir sıfırlanır. Gerçek kişisel veri girmeyin.
          </p>
        </div>
        <p className="shrink-0 lg:border-l lg:border-line lg:pl-6">
          <span className="block text-xs text-muted">
            Sonraki sıfırlama · İstanbul saati
          </span>
          {resetsAt ? (
            <time className="font-semibold tabular-nums" dateTime={resetsAt}>
              {new Intl.DateTimeFormat("tr-TR", {
                timeZone: "Europe/Istanbul",
                day: "numeric",
                month: "long",
                hour: "2-digit",
                minute: "2-digit",
                hourCycle: "h23",
              }).format(new Date(resetsAt))}
            </time>
          ) : (
            <span>Sıfırlama zamanı kontrol ediliyor…</span>
          )}
        </p>
      </div>
    </section>
  );
}

export function DemoExperience({
  enabled,
  children,
}: {
  enabled: boolean;
  children: ReactNode;
}) {
  const { status, unavailable, refresh } = useDemoStatus(enabled);
  return (
    <DemoModeContext value={enabled}>
      {enabled ? (
        <DemoBanner
          resetsAt={unavailable ? null : (status?.resetsAt ?? null)}
        />
      ) : null}
      {enabled && unavailable ? (
        <DemoUnavailable retry={() => void refresh()} />
      ) : (
        children
      )}
    </DemoModeContext>
  );
}
