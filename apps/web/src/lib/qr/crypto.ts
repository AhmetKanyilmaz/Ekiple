import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

const challengePattern =
  /^w1\.([0-9a-f-]{36})\.(\d+)\.(\d+)\.([A-Za-z0-9_-]{43})$/;

export function parseQrChallenge(token: string) {
  const match = token.match(challengePattern);
  if (!match) return null;
  return {
    entryPointId: match[1],
    securityVersion: Number(match[2]),
    window: Number(match[3]),
  };
}

export function randomSecret() {
  return randomBytes(32).toString("base64url");
}

export function asCredential(id: string, secret: string) {
  return `${id}.${secret}`;
}

export function parseCredential(value: string) {
  const separator = value.indexOf(".");
  if (separator < 1) return null;
  const id = value.slice(0, separator);
  const secret = value.slice(separator + 1);
  if (!/^[0-9a-f-]{36}$/.test(id) || secret.length < 20) return null;
  return { id, secret };
}

export function sha256Bytea(value: string) {
  return `\\x${createHash("sha256").update(value).digest("hex")}`;
}

export function createQrChallenge(
  entryPointId: string,
  securityVersion: number,
  signingSecret: string,
  now = Date.now(),
) {
  const window = Math.floor(now / 60_000);
  const unsigned = `w1.${entryPointId}.${securityVersion}.${window}`;
  const signature = createHmac("sha256", signingSecret)
    .update(unsigned)
    .digest("base64url");
  return {
    token: `${unsigned}.${signature}`,
    expiresAt: new Date((window + 1) * 60_000).toISOString(),
    window,
  };
}

export function verifyQrChallenge(
  token: string,
  expectedEntryPointId: string,
  expectedSecurityVersion: number,
  signingSecret: string,
  now = Date.now(),
) {
  const match = token.match(challengePattern);
  if (!match) return false;
  const [, entryPointId, versionText, windowText, signature] = match;
  if (
    entryPointId !== expectedEntryPointId ||
    Number(versionText) !== expectedSecurityVersion
  ) {
    return false;
  }
  const window = Number(windowText);
  const currentWindow = Math.floor(now / 60_000);
  const millisecondsIntoWindow = now - currentWindow * 60_000;
  const acceptedWindow =
    window === currentWindow ||
    (window === currentWindow - 1 && millisecondsIntoWindow < 15_000);
  if (!acceptedWindow) return false;
  const unsigned = `w1.${entryPointId}.${versionText}.${windowText}`;
  const expected = createHmac("sha256", signingSecret)
    .update(unsigned)
    .digest();
  const received = Buffer.from(signature, "base64url");
  return (
    received.length === expected.length && timingSafeEqual(received, expected)
  );
}
