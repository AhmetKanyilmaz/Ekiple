import { extname } from "node:path";

import { ApiProblem } from "@/lib/api/problem";

const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
const MIME_EXTENSIONS = {
  "application/pdf": [".pdf"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
} as const;

type DocumentMimeType = keyof typeof MIME_EXTENSIONS;

export function normalizeDocumentDisplayName(value: string) {
  const normalized = value.trim().normalize("NFC");
  if (
    normalized.length < 1 ||
    normalized.length > 160 ||
    /[\u0000-\u001f\u007f/\\]/u.test(normalized) ||
    normalized === "." ||
    normalized === ".."
  ) {
    throw new ApiProblem("INVALID_REQUEST", 400);
  }
  return normalized;
}

export function validateDocumentFile(
  bytes: Uint8Array,
  declaredMime: string,
  filename: string,
) {
  const displayName = normalizeDocumentDisplayName(filename);
  if (!(declaredMime in MIME_EXTENSIONS)) invalidFile();
  if (bytes.length < 1 || bytes.length > MAX_DOCUMENT_BYTES) invalidFile();

  const mimeType = declaredMime as DocumentMimeType;
  const extension = extname(displayName).toLowerCase();
  if (!MIME_EXTENSIONS[mimeType].includes(extension as never)) invalidFile();
  if (/\.(pdf|png|jpe?g)\.[a-z0-9]+$/iu.test(displayName)) invalidFile();

  const validSignature =
    mimeType === "application/pdf"
      ? isPdf(bytes)
      : mimeType === "image/png"
        ? isPng(bytes)
        : isJpeg(bytes);
  if (!validSignature) invalidFile();

  return { mimeType, extension };
}

function isPdf(bytes: Uint8Array) {
  if (!startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return false;
  const tail = bytes.slice(Math.max(0, bytes.length - 1024));
  const marker = [0x25, 0x25, 0x45, 0x4f, 0x46];
  return containsSequence(tail, marker);
}

function isPng(bytes: Uint8Array) {
  return (
    bytes.length >= 16 &&
    startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) &&
    bytes[12] === 0x49 &&
    bytes[13] === 0x48 &&
    bytes[14] === 0x44 &&
    bytes[15] === 0x52
  );
}

function isJpeg(bytes: Uint8Array) {
  return (
    bytes.length >= 12 &&
    startsWith(bytes, [0xff, 0xd8, 0xff]) &&
    bytes.at(-2) === 0xff &&
    bytes.at(-1) === 0xd9
  );
}

function startsWith(bytes: Uint8Array, signature: number[]) {
  return signature.every((value, index) => bytes[index] === value);
}

function containsSequence(bytes: Uint8Array, sequence: number[]) {
  for (let start = 0; start <= bytes.length - sequence.length; start += 1) {
    if (sequence.every((value, index) => bytes[start + index] === value)) {
      return true;
    }
  }
  return false;
}

function invalidFile(): never {
  throw new ApiProblem("INVALID_REQUEST", 400);
}
