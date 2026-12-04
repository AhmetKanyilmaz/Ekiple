// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DemoExperience } from "./demo-banner";
import DemoUnavailable from "@/app/demo-unavailable";
import GlobalError from "@/app/global-error";
import AppError from "@/app/error";
import { renderToStaticMarkup } from "react-dom/server";

const ready = { enabled: true, shared: true, resetsAt: "2026-12-04T12:00:00Z" };
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

async function show(enabled = true) {
  await act(async () =>
    root.render(
      <DemoExperience enabled={enabled}>
        <main>Çalışanlar</main>
      </DemoExperience>,
    ),
  );
}

describe("shared demo notice", () => {
  it.each(["network", "http"])(
    "shows maintenance after an action %s failure and recovers on retry",
    async (failure) => {
      let failed = true;
      vi.stubGlobal("fetch", (input: RequestInfo | URL) => {
        if (String(input).endsWith("/api/v1/demo/status"))
          return Promise.resolve(Response.json(ready));
        if (!failed)
          return Promise.resolve(Response.json({ data: { saved: true } }));
        if (failure === "network")
          return Promise.reject(new Error("private action secret"));
        return Promise.resolve(
          new Response("private action secret", { status: 503 }),
        );
      });
      await act(async () =>
        root.render(
          <DemoExperience enabled>
            <button
              onClick={() => {
                void fetch("/api/v1/employees", { method: "POST" }).catch(
                  () => {},
                );
              }}
            >
              Çalışanı kaydet
            </button>
          </DemoExperience>,
        ),
      );
      await act(async () => container.querySelector("button")?.click());
      expect(container.textContent).toContain("Demo yenileniyor");
      expect(container.textContent).not.toContain("private action secret");
      expect(container.textContent).not.toContain("Çalışanı kaydet");
      failed = false;
      await act(async () => container.querySelector("button")?.click());
      expect(container.textContent).toContain("Çalışanı kaydet");
      expect(container.textContent).not.toContain("Demo yenileniyor");
    },
  );

  it.each([
    { enabled: true, url: "/api/v1/employees", code: 409 },
    {
      enabled: true,
      url: "https://external.invalid/api/v1/employees",
      code: 503,
    },
    { enabled: true, url: "/assets/example.json", code: 503 },
    { enabled: false, url: "/api/v1/employees", code: 503 },
  ])(
    "leaves non-demo and non-backend failures with the caller ($url, $code, demo=$enabled)",
    async ({ enabled, url, code }) => {
      vi.stubGlobal("fetch", (input: RequestInfo | URL) =>
        Promise.resolve(
          String(input).endsWith("/api/v1/demo/status")
            ? Response.json(ready)
            : new Response("caller response", { status: code }),
        ),
      );
      await show(enabled);
      let response: Response | undefined;
      await act(async () => {
        response = await fetch(url);
      });
      expect(await response?.text()).toBe("caller response");
      expect(container.textContent).toContain("Çalışanlar");
      expect(container.textContent).not.toContain("Demo yenileniyor");
    },
  );

  it("keeps normal mode free of notices even when the status service is down", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.reject(new Error("private database password")),
    );
    await show(false);
    expect(container.querySelector('[role="status"]')).toBeNull();
    expect(container.textContent).toBe("Çalışanlar");
  });

  it("explains shared synthetic temporary data and renders the next Istanbul reset", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(Response.json(ready)));
    await show();
    const notice = container.querySelector('[role="status"]');
    expect(notice?.textContent).toMatch(/paylaşılan/i);
    expect(notice?.textContent).toMatch(/sentetik/i);
    expect(notice?.textContent).toMatch(/geçici/i);
    expect(notice?.textContent).toContain("Gerçek kişisel veri girmeyin");
    expect(notice?.textContent).toContain("15:00");
    expect(notice?.textContent).toContain("İstanbul");
    expect(notice?.querySelector("time")?.dateTime).toBe(ready.resetsAt);
    expect(container.querySelector("main")?.textContent).toBe("Çalışanlar");
  });

  it.each(["network", "http", "malformed"])(
    "replaces unsafe content after %s failure and recovers on retry",
    async (failure) => {
      let failed = true;
      vi.stubGlobal("fetch", () => {
        if (!failed) return Promise.resolve(Response.json(ready));
        if (failure === "network")
          return Promise.reject(new Error("private database password"));
        return Promise.resolve(
          failure === "http"
            ? new Response("private database password", { status: 503 })
            : Response.json({
                ...ready,
                resetsAt: "private database password",
              }),
        );
      });
      await show();
      expect(container.textContent).toContain("Demo yenileniyor");
      expect(container.textContent).not.toContain("private database password");
      expect(container.textContent).not.toContain("Çalışanlar");
      failed = false;
      await act(async () => container.querySelector("button")?.click());
      expect(container.textContent).toContain("Çalışanlar");
      expect(container.textContent).not.toContain("Demo yenileniyor");
    },
  );

  it("offers a working retry for backend failures without rendering error details", async () => {
    let retries = 0;
    await act(async () =>
      root.render(
        <DemoUnavailable
          retry={() => {
            retries++;
          }}
        />,
      ),
    );
    expect(container.textContent).toContain("Demo yenileniyor");
    await act(async () => container.querySelector("button")?.click());
    expect(retries).toBe(1);
  });

  it("global error renders a complete safe document with retry", () => {
    const html = renderToStaticMarkup(
      <GlobalError
        error={new Error("private database password")}
        reset={() => {}}
      />,
    );
    expect(html).toContain('<html lang="tr"');
    expect(html).toContain("<body");
    expect(html).toContain("Tekrar dene");
    expect(html).not.toContain("private database password");
  });

  it("keeps demo context when a backend error reaches the app boundary", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(Response.json(ready)));
    let recovered = false;
    await act(async () =>
      root.render(
        <DemoExperience enabled>
          <AppError
            error={new Error("private database password")}
            reset={() => {
              recovered = true;
            }}
          />
        </DemoExperience>,
      ),
    );
    expect(container.textContent).toContain("Demo yenileniyor");
    expect(container.textContent).not.toContain("private database password");
    await act(async () => container.querySelector("button")?.click());
    expect(recovered).toBe(true);
  });
});
