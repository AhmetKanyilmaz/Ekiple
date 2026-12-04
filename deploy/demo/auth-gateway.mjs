// Demo-only public Supabase gateway. It never receives an admin/service key.
// The browser uses this origin as its ONE Supabase base URL (not auth/v1).
const requestHeaders = new Set([
  "accept",
  "accept-profile",
  "authorization",
  "cache-control",
  "content-profile",
  "content-type",
  "if-match",
  "if-none-match",
  "prefer",
  "range",
  "range-unit",
  "x-client-info",
  "x-upsert",
  "x-supabase-api-version",
]);
const responseHeaders = new Set([
  "accept-ranges",
  "content-disposition",
  "content-range",
  "content-type",
  "etag",
  "last-modified",
  "range-unit",
  "retry-after",
]);
const safeErrorCodes = new Set([
  "23505",
  "23P01",
  "42501",
  "P0002",
  "23514",
  "22007",
  "22023",
  "P0001",
  "P0003",
  "invalid_credentials",
  "refresh_token_not_found",
  "refresh_token_already_used",
  "session_not_found",
  "user_not_found",
  "bad_jwt",
  "over_request_rate_limit",
]);

function failure(
  status,
  code = "DEMO_OPERATION_DISABLED",
  message = "Demo request could not be completed.",
) {
  return Response.json(
    { code, message },
    {
      status,
      headers: { "cache-control": "no-store" },
    },
  );
}

function trustedOrigin(value) {
  try {
    const url = new URL(value);
    if (
      url.protocol === "https:" &&
      /^[a-z0-9]{20}\.supabase\.co$/.test(url.hostname) &&
      !url.port &&
      !url.username &&
      !url.password &&
      url.pathname === "/" &&
      !url.search &&
      !url.hash
    )
      return url.origin;
  } catch {
    /* Configuration errors must not expose the configured origin. */
  }
  return null;
}

function isServerCredential(value = "") {
  const token = value.replace(/^Bearer\s+/i, "");
  if (token.startsWith("sb_secret_")) return true;
  try {
    const payload = JSON.parse(
      atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
    );
    return payload.role === "service_role" || payload.role === "supabase_admin";
  } catch {
    return false;
  }
}

function filteredHeaders(source, allowed) {
  const connectionTokens = new Set(
    (source.get("connection") ?? "")
      .toLowerCase()
      .split(",")
      .map((name) => name.trim()),
  );
  const result = new Headers();
  for (const [name, value] of source) {
    if (allowed.has(name) && !connectionTokens.has(name))
      result.set(name, value);
  }
  return result;
}

function permitted(url, method) {
  const path = url.pathname.replace(/\/$/, "");
  if (path.startsWith("/auth/v1/")) {
    if (
      method === "GET" &&
      ["/auth/v1/user", "/auth/v1/.well-known/jwks.json"].includes(path)
    )
      return true;
    if (method === "POST" && path === "/auth/v1/logout") return true;
    if (method === "POST" && path === "/auth/v1/token") {
      const grants = url.searchParams.getAll("grant_type");
      return (
        grants.length === 1 && ["password", "refresh_token"].includes(grants[0])
      );
    }
    return false;
  }
  if (path === "/rest/v1/rpc/create_owner_organization") return false;
  if (path === "/rest/v1/organizations" && method === "DELETE") return false;
  if (
    path === "/rest/v1/organization_memberships" &&
    !["GET", "HEAD"].includes(method)
  )
    return false;
  return /^\/(rest|storage|realtime|functions)\/v1(?:\/|$)/.test(path);
}

/** @param {Request} request @param {{url: string, publishableKey: string, fetch?: typeof fetch}} upstream */
export async function handleDemoAuthGateway(request, upstream) {
  const origin = trustedOrigin(upstream.url);
  if (
    !origin ||
    !upstream.publishableKey ||
    isServerCredential(upstream.publishableKey)
  )
    return failure(503, "DEMO_UNAVAILABLE");

  const url = new URL(request.url);
  // Reject ambiguous encodings before routing; storage object names may contain
  // ordinary percent-encoded UTF-8, spaces and punctuation, but never separators.
  if (url.pathname.includes("//") || /%(?:2f|5c|25|00)/i.test(url.pathname))
    return failure(400, "INVALID_REQUEST");
  try {
    if (
      decodeURIComponent(url.pathname) !== url.pathname &&
      /\/(?:auth|rest)\//.test(url.pathname)
    )
      return failure(403);
  } catch {
    return failure(400, "INVALID_REQUEST");
  }
  if (
    !["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"].includes(
      request.method,
    ) ||
    !permitted(url, request.method)
  )
    return failure(403);
  if (isServerCredential(request.headers.get("authorization") ?? ""))
    return failure(403);

  const headers = filteredHeaders(request.headers, requestHeaders);
  headers.set("apikey", upstream.publishableKey);
  const websocket =
    request.headers.get("upgrade")?.toLowerCase() === "websocket" &&
    url.pathname === "/realtime/v1/websocket";
  if (websocket) {
    headers.set("upgrade", "websocket");
    // These are protocol handshake fields, not arbitrary hop/admin headers.
    for (const name of [
      "sec-websocket-key",
      "sec-websocket-version",
      "sec-websocket-protocol",
      "sec-websocket-extensions",
    ]) {
      if (request.headers.has(name))
        headers.set(name, request.headers.get(name));
    }
  }
  // Construct from a fixed origin and the already-validated path, never a
  // caller-supplied URL parameter or a Location header.
  const destination = new URL(origin);
  destination.pathname = url.pathname;
  destination.search = url.search;
  if (destination.searchParams.has("apikey"))
    destination.searchParams.set("apikey", upstream.publishableKey);
  try {
    const forwarded = new Request(destination, {
      method: request.method,
      headers,
      redirect: "manual",
      ...(!["GET", "HEAD"].includes(request.method)
        ? { body: request.body, duplex: "half" }
        : {}),
      signal: request.signal,
    });
    const response = await (upstream.fetch ?? fetch)(forwarded);
    if (response.status >= 300 && response.status < 400)
      return failure(502, "DEMO_UNAVAILABLE");
    if (!response.ok && !(websocket && response.status === 101)) {
      let code = "UPSTREAM_ERROR";
      let message;
      try {
        const error = await response.json();
        if (safeErrorCodes.has(error.code)) code = error.code;
        // Existing RPC consumers distinguish these fixed business conditions.
        // Emit only a local constant, never the original message/details/hint.
        if (code === "P0001" && typeof error.message === "string") {
          message = ["PERIOD_CLOSED", "TIMESHEET_BLOCKED"].find((value) =>
            error.message.includes(value),
          );
        }
        if (
          code === "23514" &&
          error.message === "shift with attendance cannot be cancelled"
        )
          message = "shift with attendance cannot be cancelled";
      } catch {
        /* Never return raw upstream errors. */
      }
      return failure(response.status, code, message);
    }
    const publicHeaders = filteredHeaders(response.headers, responseHeaders);
    publicHeaders.set("cache-control", "no-store");
    return new Response(response.body, {
      status: response.status,
      headers: publicHeaders,
      ...(websocket && response.webSocket
        ? { webSocket: response.webSocket }
        : {}),
    });
  } catch {
    return failure(502, "DEMO_UNAVAILABLE");
  }
}

export default {
  async fetch(request, env) {
    let appOrigin;
    try {
      const configured = new URL(env.DEMO_APP_ORIGIN);
      if (
        configured.protocol !== "https:" ||
        configured.origin !== env.DEMO_APP_ORIGIN
      )
        throw new Error();
      appOrigin = configured.origin;
    } catch {
      return failure(503, "DEMO_UNAVAILABLE");
    }
    const callerOrigin = request.headers.get("origin");
    if (callerOrigin && callerOrigin !== appOrigin) return failure(403);
    const response =
      request.method === "OPTIONS"
        ? new Response(null, { status: 204 })
        : await handleDemoAuthGateway(request, {
            url: env.SUPABASE_SERVER_URL,
            publishableKey: env.SUPABASE_PUBLISHABLE_KEY,
          });
    if (callerOrigin === appOrigin) {
      response.headers.set("access-control-allow-origin", appOrigin);
      response.headers.set(
        "access-control-allow-methods",
        "GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS",
      );
      response.headers.set(
        "access-control-allow-headers",
        [...requestHeaders, "apikey"].join(", "),
      );
      response.headers.set(
        "access-control-expose-headers",
        "content-range, range-unit, content-disposition, etag",
      );
      response.headers.set("vary", "Origin");
    }
    response.headers.set("cache-control", "no-store");
    return response;
  },
};
