import { createRequire } from "node:module";

import { assertDemoResetConfig } from "./config.mjs";

// Reuse the workspace's pinned Supabase SDK; never import these scripts in web code.
const require = createRequire(
  new URL("../../apps/web/package.json", import.meta.url),
);

export function createDemoClient(config) {
  assertDemoResetConfig(config);
  const { createClient } = require("@supabase/supabase-js");
  return createClient(config.supabaseUrl, config.serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
