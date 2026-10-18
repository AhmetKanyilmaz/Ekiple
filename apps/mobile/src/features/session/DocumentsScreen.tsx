import type { EmployeeDocument } from "@workforce/contracts";
import { useEffect, useState } from "react";
import { Linking, Text, View } from "react-native";

import { apiRequest } from "../../lib/api";
import { EmptyState } from "../../ui/EmptyState";
import { PressableSurface } from "../../ui/PressableSurface";
import { ui } from "./ui";
import { canOpenDocumentUrl, presentDocuments } from "./document-presentation";

export function DocumentsScreen({ employeeId }: { employeeId: string | null }) {
  const [documents, setDocuments] = useState<EmployeeDocument[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  useEffect(() => {
    if (!employeeId) return;
    apiRequest<EmployeeDocument[]>(`/api/v1/employees/${employeeId}/documents`)
      .then(setDocuments)
      .catch(() => setError("Belgeleriniz şu anda alınamadı."));
  }, [employeeId]);

  async function openDocument(document: EmployeeDocument) {
    setPendingId(document.id);
    setError(null);
    try {
      const data = await apiRequest<{ url: string }>(
        `/api/v1/employee-documents/${document.id}/download`,
      );
      if (!canOpenDocumentUrl(data.url)) throw new Error("unsafe-url");
      await Linking.openURL(data.url);
    } catch {
      setError("Belge açılamadı. Bağlantınızı kontrol edip tekrar deneyin.");
    } finally {
      setPendingId(null);
    }
  }

  const items = presentDocuments(
    documents,
    new Date().toISOString().slice(0, 10),
  );
  return (
    <View>
      <Text style={ui.title}>Belgelerim</Text>
      <Text style={ui.description}>
        Belgelerinizi görüntüleyin ve gerektiğinde güncel, kısa ömürlü
        bağlantıyla açın.
      </Text>
      {error ? <Text style={ui.error}>{error}</Text> : null}
      {items.length ? (
        items.map((document) => (
          <View key={document.id} style={ui.card}>
            <Text style={ui.cardTitle}>
              {documents.find((item) => item.id === document.id)?.displayName ??
                "Belge"}
            </Text>
            <Text style={ui.muted}>
              {document.label}
              {document.expiresOn ? ` · ${document.expiresOn}` : ""}
            </Text>
            <PressableSurface
              accessibilityLabel="Belgeyi aç"
              disabled={pendingId === document.id}
              onPress={() =>
                void openDocument(
                  documents.find((item) => item.id === document.id)!,
                )
              }
              style={ui.secondaryButton}
            >
              <Text style={ui.secondaryButtonText}>
                {pendingId === document.id ? "Açılıyor…" : "Belgeyi aç"}
              </Text>
            </PressableSurface>
          </View>
        ))
      ) : (
        <EmptyState
          title="Henüz belge yok"
          description="Size eklenen belgeler burada görünür."
        />
      )}
    </View>
  );
}
