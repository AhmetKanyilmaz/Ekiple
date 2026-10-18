export type DocumentPresentationInput = {
  id: string;
  status: "CURRENT" | "SUPERSEDED";
  expiresOn: string | null;
};

export function presentDocuments(
  documents: readonly DocumentPresentationInput[],
  today: string,
) {
  return documents.map((document) => ({
    ...document,
    label:
      document.status === "SUPERSEDED"
        ? "Eski sürüm"
        : document.expiresOn && document.expiresOn < today
          ? "Süresi geçti"
          : "Geçerli",
  }));
}

export function resolveDocumentNotification(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const value = payload as Record<string, unknown>;
  return value.target === "document" && typeof value.documentId === "string"
    ? value.documentId
    : null;
}

export function canOpenDocumentUrl(url: string): boolean {
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}
