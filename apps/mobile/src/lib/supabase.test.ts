import { getSupabaseClient } from "./supabase";
import { saveInstallationConfig } from "./installation-config";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { createClient } = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock("react-native-url-polyfill/auto", () => ({}));
vi.mock("expo-sqlite/localStorage/install", () => ({}));
vi.mock("@supabase/supabase-js", () => ({ createClient }));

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

beforeEach(() => {
  const values = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
  createClient.mockReset();
  createClient.mockImplementation(() => ({
    marker: createClient.mock.calls.length,
  }));
});

afterEach(() => vi.unstubAllGlobals());

describe("runtime Supabase client", () => {
  it("fails closed before any installation is selected", () => {
    expect(() => getSupabaseClient()).toThrow("INSTALLATION_NOT_CONFIGURED");
    expect(createClient).not.toHaveBeenCalled();
  });

  it("caches only the client for the selected installation", () => {
    saveInstallationConfig(manifest);
    const first = getSupabaseClient();
    expect(getSupabaseClient()).toBe(first);
    expect(createClient).toHaveBeenCalledWith(
      manifest.supabaseOrigin,
      manifest.publishableKey,
      expect.objectContaining({ auth: expect.any(Object) }),
    );

    saveInstallationConfig({
      ...manifest,
      installationId: "46a33ab5-e87e-48f5-8af1-7f6f56a2cf9a",
      supabaseOrigin: "https://other.example.com",
      publishableKey: "sb_publishable_other-example-key",
    });
    expect(getSupabaseClient()).not.toBe(first);
    expect(createClient).toHaveBeenCalledTimes(2);
  });
});
