/** Fail before requests: a local web app can still point at a hosted database. */
export function assertLocalDemoE2ETarget(baseURL, environment) {
  if (
    environment.DEMO_E2E !== "true" ||
    environment.DEMO_E2E_DISPOSABLE !== "true"
  ) {
    throw new Error(
      "Local demo E2E requires explicit disposable-environment acknowledgement.",
    );
  }
  const origins = [
    baseURL,
    environment.SUPABASE_PUBLIC_URL,
    environment.SUPABASE_INTERNAL_URL,
  ];
  if (environment.SUPABASE_SERVER_URL)
    origins.push(environment.SUPABASE_SERVER_URL);
  for (const origin of origins) {
    let url;
    try {
      url = new URL(origin);
    } catch {
      throw new Error(
        "Local demo E2E requires valid local web and backend origins.",
      );
    }
    if (
      !["http:", "https:"].includes(url.protocol) ||
      !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
      url.username ||
      url.password
    ) {
      throw new Error(
        "Local demo E2E refuses non-loopback web or backend origins.",
      );
    }
  }
}
