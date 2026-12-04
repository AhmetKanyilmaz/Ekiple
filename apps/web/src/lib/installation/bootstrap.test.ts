import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  completeInstallationBootstrap,
  type BootstrapDependencies,
} from "./bootstrap";

const input = {
  token: Buffer.alloc(32, 1).toString("base64url"),
  organizationName: "Example Cafe",
  fullName: "Owner Name",
  email: "owner@example.com",
  password: "StrongPass!2026",
  passwordConfirmation: "StrongPass!2026",
};
const installationId = "c6000000-0000-4000-8000-000000000001";

function dependencies(
  overrides: Partial<BootstrapDependencies> = {},
): BootstrapDependencies {
  return {
    installationId,
    validateToken: vi.fn().mockResolvedValue("initial"),
    findTaggedUser: vi.fn().mockResolvedValue(null),
    createTaggedUser: vi.fn().mockResolvedValue({
      id: "c6000000-0000-4000-8000-000000000002",
      email: input.email,
    }),
    updateTaggedUser: vi.fn().mockResolvedValue(undefined),
    completeOwner: vi
      .fn()
      .mockResolvedValue("c6000000-0000-4000-8000-000000000003"),
    ...overrides,
  };
}

describe("installation owner bootstrap", () => {
  it("creates a tagged Auth user and completes the tenant with only the token digest", async () => {
    const deps = dependencies();
    await expect(completeInstallationBootstrap(input, deps)).resolves.toEqual({
      organizationId: "c6000000-0000-4000-8000-000000000003",
    });
    expect(deps.validateToken).toHaveBeenCalledWith(
      expect.stringMatching(/^[a-f0-9]{64}$/),
    );
    expect(deps.createTaggedUser).toHaveBeenCalledWith(
      expect.objectContaining({
        email: input.email,
        password: input.password,
        installationId,
        purpose: "initial",
      }),
    );
    expect(deps.completeOwner).toHaveBeenCalledWith(
      expect.stringMatching(/^[a-f0-9]{64}$/),
      "c6000000-0000-4000-8000-000000000002",
      input.organizationName,
    );
  });

  it("reuses the installation-tagged Auth user after a partial database failure", async () => {
    const existing = {
      id: "c6000000-0000-4000-8000-000000000002",
      email: input.email,
    };
    const completeOwner = vi
      .fn()
      .mockRejectedValueOnce(
        new Error("provider error containing StrongPass!2026"),
      )
      .mockResolvedValue("c6000000-0000-4000-8000-000000000003");
    const deps = dependencies({
      findTaggedUser: vi.fn().mockResolvedValue(existing),
      completeOwner,
    });

    await expect(
      completeInstallationBootstrap(input, deps),
    ).rejects.toMatchObject({
      code: "INTERNAL_ERROR",
    });
    await expect(completeInstallationBootstrap(input, deps)).resolves.toEqual({
      organizationId: "c6000000-0000-4000-8000-000000000003",
    });
    expect(deps.createTaggedUser).not.toHaveBeenCalled();
    expect(deps.updateTaggedUser).toHaveBeenCalledTimes(2);
    expect(completeOwner).toHaveBeenCalledTimes(2);
  });

  it("does not reveal a submitted token, its digest, or password in errors", async () => {
    const deps = dependencies({
      validateToken: vi.fn().mockRejectedValue(new Error(input.token)),
    });
    let message = "";
    try {
      await completeInstallationBootstrap(input, deps);
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    expect(message).not.toContain(input.token);
    expect(message).not.toContain(input.password);
    expect(message).not.toMatch(/[a-f0-9]{64}/);
  });

  it("rejects a recovery link on the initial-setup route before Auth changes", async () => {
    const deps = dependencies({
      validateToken: vi.fn().mockResolvedValue("recovery"),
    });
    await expect(
      completeInstallationBootstrap(input, deps, "initial"),
    ).rejects.toMatchObject({ code: "INVALID_REQUEST" });
    expect(deps.findTaggedUser).not.toHaveBeenCalled();
    expect(deps.createTaggedUser).not.toHaveBeenCalled();
  });
});
