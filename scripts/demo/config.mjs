import { inspect } from "node:util";

const approvedConfigs = new WeakSet();

/** Parse and bind every remote target before any destructive operation. */
export function readDemoResetConfig(env) {
  const required = [
    "DEMO_PROJECT_REF",
    "EXPECTED_DEMO_PROJECT_REF",
    "DEMO_DATABASE_URL",
    "DEMO_SUPABASE_URL",
    "DEMO_SERVICE_ROLE_KEY",
    "DEMO_OWNER_EMAIL",
    "DEMO_OWNER_PASSWORD",
  ];
  for (const key of required) {
    if (typeof env[key] !== "string" || !env[key].trim()) {
      throw new Error(`Missing required demo setting: ${key}.`);
    }
  }
  const projectRef = env.DEMO_PROJECT_REF;
  if (
    !/^[a-z]{20}$/.test(projectRef) ||
    projectRef !== env.EXPECTED_DEMO_PROJECT_REF ||
    projectRef === env.PRODUCTION_PROJECT_REF
  ) {
    throw new Error(
      "Demo project references must match and exclude production.",
    );
  }

  let database;
  let supabase;
  try {
    database = new URL(env.DEMO_DATABASE_URL);
    supabase = new URL(env.DEMO_SUPABASE_URL);
    // A malformed escape must fail before handing the URL to another parser.
    decodeURIComponent(database.password);
  } catch {
    throw new Error("Invalid demo connection URL.");
  }
  if (
    supabase.protocol !== "https:" ||
    supabase.hostname !== `${projectRef}.supabase.co` ||
    supabase.port ||
    supabase.username ||
    supabase.password ||
    supabase.pathname !== "/" ||
    supabase.search ||
    supabase.hash
  ) {
    throw new Error(
      "DEMO_SUPABASE_URL must be the guarded project's HTTPS origin.",
    );
  }
  const direct =
    database.hostname === `db.${projectRef}.supabase.co` &&
    database.username === "postgres";
  const pooler =
    /^[a-z0-9-]+\.pooler\.supabase\.com$/.test(database.hostname) &&
    database.username === `postgres.${projectRef}`;
  if (
    !["postgres:", "postgresql:"].includes(database.protocol) ||
    !(direct || pooler) ||
    !database.password ||
    !["", "5432", "6543"].includes(database.port) ||
    database.pathname !== "/postgres" ||
    database.search ||
    database.hash
  ) {
    throw new Error("DEMO_DATABASE_URL must target the guarded demo database.");
  }
  if (env.DEMO_OWNER_EMAIL !== "owner@workforce-demo.invalid") {
    throw new Error(
      "DEMO_OWNER_EMAIL must be the fixed .invalid fixture owner.",
    );
  }
  const config = {
    projectRef,
    supabaseUrl: supabase.origin,
    ownerEmail: env.DEMO_OWNER_EMAIL,
  };
  // Avoid accidental credential disclosure by console.log, inspection, or JSON.
  Object.defineProperties(config, {
    databaseUrl: { value: env.DEMO_DATABASE_URL },
    serviceRoleKey: { value: env.DEMO_SERVICE_ROLE_KEY },
    ownerPassword: { value: env.DEMO_OWNER_PASSWORD },
    [inspect.custom]: {
      value: () => ({ ...config, credentials: "[redacted]" }),
    },
  });
  approvedConfigs.add(config);
  return Object.freeze(config);
}

/** Reject hand-built or modified objects, even when phases are called directly. */
export function assertDemoResetConfig(config) {
  if (!approvedConfigs.has(config)) {
    throw new Error("A validated demo reset configuration is required.");
  }
}
