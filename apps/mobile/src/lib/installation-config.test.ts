import { afterEach, describe, expect, it, vi } from "vitest";

import {
  clearInstallationConfig,
  loadInstallationConfig,
  saveInstallationConfig,
} from "./installation-config";

const manifest = {
  prefix: "EKIPLE-CONNECTION",
  version: 1,
  installationId: "eb1e7878-9625-4c36-ae48-c1d33c899e00",
  installationName: "Ekiple Merkez",
  apiOrigin: "https://panel.example.com",
  supabaseOrigin: "https://auth.example.com",
  publishableKey: "sb_publishable_public-example-key",
  serverVersion: "1.4.2",
} as const;

function createStorage() {
  const values = new Map<string, string>();
  return {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => values.set(key, value)),
    removeItem: vi.fn((key: string) => values.delete(key)),
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("mobile installation config storage", () => {
  it("persists a validated connection across reloads", () => {
    const storage = createStorage();
    vi.stubGlobal("localStorage", storage);

    saveInstallationConfig(manifest);

    expect(storage.setItem).toHaveBeenCalledWith(
      "ekiple.installation.v1",
      JSON.stringify(manifest),
    );
    expect(loadInstallationConfig()).toEqual(manifest);
  });

  it("ignores malformed or unsafe persisted configuration", () => {
    const storage = createStorage();
    storage.setItem(
      "ekiple.installation.v1",
      JSON.stringify({ ...manifest, apiOrigin: "http://public.example.com" }),
    );
    vi.stubGlobal("localStorage", storage);

    expect(loadInstallationConfig()).toBeNull();
  });

  it("clears the persisted server selection", async () => {
    const storage = createStorage();
    vi.stubGlobal("localStorage", storage);
    saveInstallationConfig(manifest);

    await clearInstallationConfig();

    expect(storage.removeItem).toHaveBeenCalledWith("ekiple.installation.v1");
    expect(loadInstallationConfig()).toBeNull();
  });
});
