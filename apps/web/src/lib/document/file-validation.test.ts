import { describe, expect, it } from "vitest";

import {
  normalizeDocumentDisplayName,
  validateDocumentFile,
} from "./file-validation";

const bytes = (...values: number[]) => new Uint8Array(values);

describe("document file validation", () => {
  it.each([
    [
      "application/pdf",
      "certificate.pdf",
      bytes(
        0x25,
        0x50,
        0x44,
        0x46,
        0x2d,
        0x31,
        0x2e,
        0x37,
        0x0a,
        0x25,
        0x25,
        0x45,
        0x4f,
        0x46,
      ),
    ],
    [
      "image/png",
      "certificate.png",
      bytes(
        0x89,
        0x50,
        0x4e,
        0x47,
        0x0d,
        0x0a,
        0x1a,
        0x0a,
        0x00,
        0x00,
        0x00,
        0x0d,
        0x49,
        0x48,
        0x44,
        0x52,
      ),
    ],
    [
      "image/jpeg",
      "certificate.jpg",
      bytes(
        0xff,
        0xd8,
        0xff,
        0xe0,
        0x00,
        0x10,
        0x4a,
        0x46,
        0x49,
        0x46,
        0xff,
        0xd9,
      ),
    ],
  ])("accepts a valid %s signature", (mimeType, filename, content) => {
    expect(validateDocumentFile(content, mimeType, filename)).toEqual({
      mimeType,
      extension: filename.slice(filename.lastIndexOf(".")),
    });
  });

  it("rejects mismatched MIME, extension, and magic bytes", () => {
    const pdf = bytes(
      0x25,
      0x50,
      0x44,
      0x46,
      0x2d,
      0x31,
      0x0a,
      0x25,
      0x25,
      0x45,
      0x4f,
      0x46,
    );
    expect(() => validateDocumentFile(pdf, "image/png", "file.png")).toThrow();
    expect(() =>
      validateDocumentFile(pdf, "application/pdf", "file.jpg"),
    ).toThrow();
    expect(() =>
      validateDocumentFile(pdf, "application/pdf", "file.pdf.exe"),
    ).toThrow();
  });

  it.each([
    new Uint8Array(),
    bytes(0x25, 0x50, 0x44, 0x46, 0x2d),
    bytes(0xff, 0xd8, 0xff),
    bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
  ])("rejects empty or truncated content", (content) => {
    expect(() =>
      validateDocumentFile(content, "application/pdf", "file.pdf"),
    ).toThrow();
  });

  it("enforces the five megabyte boundary", () => {
    const valid = new Uint8Array(5 * 1024 * 1024);
    valid.set([0xff, 0xd8, 0xff, 0xe0]);
    valid.set([0xff, 0xd9], valid.length - 2);
    expect(
      validateDocumentFile(valid, "image/jpeg", "photo.jpeg"),
    ).toMatchObject({ mimeType: "image/jpeg" });
    expect(() =>
      validateDocumentFile(
        new Uint8Array(5 * 1024 * 1024 + 1),
        "image/jpeg",
        "photo.jpg",
      ),
    ).toThrow();
  });

  it("normalizes display names without accepting path or control characters", () => {
    expect(normalizeDocumentDisplayName("  İlk yardım sertifikası.pdf  ")).toBe(
      "İlk yardım sertifikası.pdf",
    );
    expect(() => normalizeDocumentDisplayName("../secret.pdf")).toThrow();
    expect(() => normalizeDocumentDisplayName("folder\\secret.pdf")).toThrow();
    expect(() => normalizeDocumentDisplayName("bad\u0000.pdf")).toThrow();
  });
});
