import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const { createClient } = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  },
  redirect: (href: string) => {
    throw Object.assign(new Error(`NEXT_REDIRECT;${href}`), {
      digest: `NEXT_REDIRECT;push;${href};307;`,
    });
  },
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));

import RegisterPage from "./page";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("registration page access", () => {
  it("returns not found in demo mode before loading an Auth session", async () => {
    vi.stubEnv("DEMO_MODE", "true");
    vi.stubEnv("DEMO_OWNER_USER_ID", "d3000000-0000-4000-8000-000000001001");
    await expect(RegisterPage()).rejects.toThrow(
      "NEXT_HTTP_ERROR_FALLBACK;404",
    );
    expect(createClient).not.toHaveBeenCalled();
  });
  it("preserves the normal authenticated registration redirect", async () => {
    vi.stubEnv("DEMO_MODE", "false");
    createClient.mockResolvedValue({
      auth: { getUser: async () => ({ data: { user: { id: "user" } } }) },
    });
    await expect(RegisterPage()).rejects.toMatchObject({
      digest: expect.stringContaining("/onboarding"),
    });
  });

  it("explains that company setup is available only through local installation", async () => {
    vi.stubEnv("DEMO_MODE", "false");
    createClient.mockResolvedValue({
      auth: { getUser: async () => ({ data: { user: null } }) },
    });

    const page = await RegisterPage();
    const html = renderToStaticMarkup(page);

    expect(html).toContain(
      "Yeni şirketler yalnızca yerel kurulum sırasında oluşturulabilir.",
    );
    expect(html).toContain("/login");
    expect(html).not.toContain('name="password"');
    expect(html).not.toContain("Şirket hesabı oluştur");
  });
});
