import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const { createClient } = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
  redirect: (href: string) => {
    throw Object.assign(new Error(`NEXT_REDIRECT;${href}`), {
      digest: `NEXT_REDIRECT;push;${href};307;`,
    });
  },
}));

import OnboardingPage from "./page";

describe("owner onboarding after public registration closes", () => {
  it("directs unassigned users to the local one-time setup link", async () => {
    createClient.mockResolvedValue({
      auth: {
        getUser: async () => ({
          data: { user: { id: "user", user_metadata: {} } },
        }),
      },
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({ maybeSingle: async () => ({ data: null }) }),
          }),
        }),
      }),
    });

    const page = await OnboardingPage();
    const html = renderToStaticMarkup(page);

    expect(html).toContain(
      "Yeni şirket hesabı yalnızca yerel kurulum bağlantısıyla oluşturulabilir.",
    );
    expect(html).not.toContain("Şirketimi oluştur");
    expect(html).not.toContain('name="organizationName"');
  });
});
