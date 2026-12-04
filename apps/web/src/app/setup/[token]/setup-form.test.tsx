// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { replace, refresh } = vi.hoisted(() => ({
  replace: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, refresh }) }));

import { SetupForm } from "./setup-form";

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
  vi.clearAllMocks();
});

describe("installation setup form", () => {
  it("submits the token only to the route matching the setup purpose", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        Response.json({ data: { organizationId: "org-id" } }, { status: 201 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const token = Buffer.alloc(32, 4).toString("base64url");
    await act(async () =>
      root.render(<SetupForm token={token} purpose="recovery" />),
    );
    for (const [name, value] of Object.entries({
      organizationName: "Example Cafe",
      fullName: "Owner Name",
      email: "owner@example.com",
      password: "StrongPass!2026",
      passwordConfirmation: "StrongPass!2026",
    })) {
      const input = container.querySelector<HTMLInputElement>(
        `[name="${name}"]`,
      );
      expect(input).not.toBeNull();
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!.call(input, value);
      input!.dispatchEvent(new Event("input", { bubbles: true }));
      input!.dispatchEvent(new Event("change", { bubbles: true }));
    }

    await act(async () => {
      container
        .querySelector<HTMLButtonElement>("button[type=submit]")!
        .click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/installation/recovery",
      expect.objectContaining({ method: "POST" }),
    );
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
      token,
      email: "owner@example.com",
    });
    expect(replace).toHaveBeenCalledWith("/login");
  });

  it("does not reveal the raw token in visible page text", async () => {
    await act(async () =>
      root.render(<SetupForm token="secret-token-value" purpose="initial" />),
    );
    expect(container.textContent).not.toContain("secret-token-value");
    expect(container.textContent).toContain("Şirket hesabınızı oluşturun");
  });
});
