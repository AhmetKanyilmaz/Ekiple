import { describe, expect, it } from "vitest";

import {
  canOpenDocumentUrl,
  presentDocuments,
  resolveDocumentNotification,
} from "./document-presentation";

describe("document presentation", () => {
  it("labels current, historical, and expired documents", () => {
    expect(
      presentDocuments(
        [
          { id: "1", status: "CURRENT", expiresOn: "2026-10-17" },
          { id: "2", status: "SUPERSEDED", expiresOn: null },
          { id: "3", status: "CURRENT", expiresOn: "2026-10-20" },
        ],
        "2026-10-18",
      ).map((item) => item.label),
    ).toEqual(["Süresi geçti", "Eski sürüm", "Geçerli"]);
  });

  it("keeps empty lists empty and maps inaccessible document notification safely", () => {
    expect(presentDocuments([], "2026-10-18")).toEqual([]);
    expect(resolveDocumentNotification({ target: "document" })).toBeNull();
    expect(
      resolveDocumentNotification({ target: "document", documentId: "id" }),
    ).toBe("id");
  });

  it("opens only HTTPS signed download URLs", () => {
    expect(canOpenDocumentUrl("https://storage.example/signed")).toBe(true);
    expect(canOpenDocumentUrl("http://storage.example/signed")).toBe(false);
    expect(canOpenDocumentUrl("javascript:alert(1)")).toBe(false);
  });
});
