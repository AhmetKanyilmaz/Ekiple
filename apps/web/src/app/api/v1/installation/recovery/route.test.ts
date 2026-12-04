import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/installation/bootstrap", () => ({
  completeInstallationBootstrap: vi.fn(),
}));

import { completeInstallationBootstrap } from "@/lib/installation/bootstrap";
import { POST } from "./route";

const validInput = {
  token: Buffer.alloc(32, 2).toString("base64url"),
  organizationName: "Existing Cafe",
  fullName: "Recovered Owner",
  email: "recovered@example.com",
  password: "StrongPass!2026",
  passwordConfirmation: "StrongPass!2026",
};

afterEach(() => vi.clearAllMocks());

describe("installation recovery route", () => {
  it("restores the owner without exposing a different setup flow contract", async () => {
    vi.mocked(completeInstallationBootstrap).mockResolvedValue({
      organizationId: "c6000000-0000-4000-8000-000000000003",
    });
    const response = await POST(
      new Request("https://install.example.com/api/v1/installation/recovery", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(validInput),
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(completeInstallationBootstrap).toHaveBeenCalledWith(
      validInput,
      undefined,
      "recovery",
    );
  });
});
