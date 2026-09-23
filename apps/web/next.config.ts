import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  allowedDevOrigins: ["127.0.0.1"],
  devIndicators: false,
  // Project instructions live in the repository docs; avoid generated agent files.
  agentRules: false,
};

export default nextConfig;
