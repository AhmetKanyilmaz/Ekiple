import type { NextConfig } from "next";

import { getAllowedDevOrigins } from "./src/lib/dev-origins";

const nextConfig: NextConfig = {
  output: "standalone",
  allowedDevOrigins: getAllowedDevOrigins(process.env.DEV_ALLOWED_ORIGINS),
  devIndicators: false,
  // Project instructions live in the repository docs; avoid generated agent files.
  agentRules: false,
};

export default nextConfig;
