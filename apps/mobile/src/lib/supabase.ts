import "react-native-url-polyfill/auto";
import "expo-sqlite/localStorage/install";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@workforce/contracts";

import { loadInstallationConfig } from "./installation-config";

let cached:
  | {
      installationId: string;
      supabaseOrigin: string;
      publishableKey: string;
      client: SupabaseClient<Database>;
    }
  | undefined;

export function getSupabaseClient(): SupabaseClient<Database> {
  const installation = loadInstallationConfig();
  if (!installation) throw new Error("INSTALLATION_NOT_CONFIGURED");

  if (
    cached?.installationId === installation.installationId &&
    cached.supabaseOrigin === installation.supabaseOrigin &&
    cached.publishableKey === installation.publishableKey
  ) {
    return cached.client;
  }

  const client = createClient<Database>(
    installation.supabaseOrigin,
    installation.publishableKey,
    {
      auth: {
        storage: globalThis.localStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    },
  );
  cached = {
    installationId: installation.installationId,
    supabaseOrigin: installation.supabaseOrigin,
    publishableKey: installation.publishableKey,
    client,
  };
  return client;
}
