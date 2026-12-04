import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/installation/bootstrap", () => ({
  completeInstallationBootstrap: vi.fn(),
}));

import { completeInstallationBootstrap } from "@/lib/installation/bootstrap";
import { POST } from "./route";

const validInput = {
  token: Buffer.alloc(32, 1).toString("base64url"),
  organizationName: "Example Cafe",
  fullName: "Owner Name",
  email: "owner@example.com",
  password: "StrongPass!2026",
  passwordConfirmation: "StrongPass!2026",
};

afterEach(() => vi.clearAllMocks());

describe("installation bootstrap route", () => {
  it("creates the initial owner and returns a private response", async () => {
    vi.mocked(completeInstallationBootstrap).mockResolvedValue({
      organizationId: "c6000000-0000-4000-8000-000000000003",
    });
    const response = await POST(
      new Request("https://install.example.com/api/v1/installation/bootstrap", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(validInput),
      }),
    );

    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.json()).toMatchObject({
      data: { organizationId: "c6000000-0000-4000-8000-000000000003" },
    });
    expect(completeInstallationBootstrap).toHaveBeenCalledWith(
      validInput,
      undefined,
      "initial",
    );
  });

  it("does not return tokens or passwords when setup fails", async () => {
    vi.mocked(completeInstallationBootstrap).mockRejectedValue(
      new Error(`${validInput.token} ${validInput.password}`),
    );
    const response = await POST(
      new Request("https://install.example.com/api/v1/installation/bootstrap", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(validInput),
      }),
    );

    const body = await response.text();
    expect(response.status).toBe(500);
    expect(body).not.toContain(validInput.token);
    expect(body).not.toContain(validInput.password);
  });
});
