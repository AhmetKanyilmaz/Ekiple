import { networkInterfaces } from "node:os";

type InterfaceAddress = {
  address: string;
  family: string | number;
  internal: boolean;
};

export function buildAllowedDevOrigins(
  addresses: InterfaceAddress[],
  configuredOrigins = "",
) {
  const origins = new Set(["127.0.0.1"]);

  for (const address of addresses) {
    if (!address.internal && address.family === "IPv4") {
      origins.add(address.address);
    }
  }

  for (const value of configuredOrigins.split(",")) {
    const origin = normalizeOrigin(value);
    if (origin) origins.add(origin);
  }

  return [...origins];
}

export function getAllowedDevOrigins(configuredOrigins = "") {
  const addresses = Object.values(networkInterfaces()).flatMap(
    (entries) => entries ?? [],
  );
  return buildAllowedDevOrigins(addresses, configuredOrigins);
}

function normalizeOrigin(value: string) {
  const candidate = value.trim();
  if (!candidate) return null;
  if (candidate.startsWith("*.")) return candidate;

  try {
    return new URL(
      candidate.includes("://") ? candidate : `https://${candidate}`,
    ).hostname;
  } catch {
    return null;
  }
}
