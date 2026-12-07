import { randomUUID } from "node:crypto";

import type { Database } from "@workforce/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";

import { ApiProblem } from "@/lib/api/problem";

type DocumentStorage = {
  storage: {
    from(bucket: string): {
      upload(
        path: string,
        content: Uint8Array,
        options: { contentType: string; upsert: boolean },
      ): PromiseLike<{ error: unknown | null }>;
      remove(paths: string[]): PromiseLike<{ error: unknown | null }>;
      createSignedUrl(
        path: string,
        expiresIn: number,
        options?: { download: string },
      ): PromiseLike<{
        data: { signedUrl: string } | null;
        error: unknown | null;
      }>;
    };
  };
};

export async function uploadEmployeeDocument({
  supabase,
  storage,
  organizationId,
  actorUserId,
  employeeId,
  documentTypeId,
  displayName,
  mimeType,
  content,
  issuedOn,
  expiresOn,
  idFactory = randomUUID,
}: {
  supabase: SupabaseClient<Database>;
  storage: DocumentStorage;
  organizationId: string;
  actorUserId: string;
  employeeId: string;
  documentTypeId: string;
  displayName: string;
  mimeType: "application/pdf" | "image/jpeg" | "image/png";
  content: Uint8Array;
  issuedOn: string | null;
  expiresOn: string | null;
  idFactory?: () => string;
}) {
  const documentId = idFactory();
  const storagePath = `${organizationId}/${employeeId}/${documentId}/1`;
  const bucket = storage.storage.from("employee-documents");
  const uploaded = await bucket.upload(storagePath, content, {
    contentType: mimeType,
    upsert: false,
  });
  if (uploaded.error) throw new ApiProblem("INTERNAL_ERROR", 500);

  const registered = await supabase.rpc("create_employee_document", {
    p_actor_user_id: actorUserId,
    p_document_id: documentId,
    p_document_type_id: documentTypeId,
    p_employee_id: employeeId,
    p_display_name: displayName,
    p_storage_path: storagePath,
    p_mime_type: mimeType,
    p_size_bytes: content.byteLength,
    p_issued_on: issuedOn,
    p_expires_on: expiresOn,
  });
  if (registered.error) {
    await bucket.remove([storagePath]);
    throw mapDocumentError(registered.error);
  }
  return registered.data;
}

export async function createDocumentDownload(
  supabase: SupabaseClient<Database>,
  storage: DocumentStorage,
  documentId: string,
  inline = false,
) {
  const result = await supabase
    .from("employee_documents")
    .select("storage_path, display_name, mime_type")
    .eq("id", documentId)
    .maybeSingle();
  if (result.error) throw new ApiProblem("INTERNAL_ERROR", 500);
  if (!result.data) throw new ApiProblem("NOT_FOUND", 404);

  const extension =
    { "application/pdf": ".pdf", "image/jpeg": ".jpg", "image/png": ".png" }[
      result.data.mime_type
    ] ?? "";
  const fileName = result.data.display_name.toLowerCase().endsWith(extension)
    ? result.data.display_name
    : result.data.display_name + extension;
  const signed = await storage.storage
    .from("employee-documents")
    .createSignedUrl(
      result.data.storage_path,
      60,
      inline
        ? undefined
        : {
            download: fileName,
          },
    );
  if (signed.error || !signed.data) {
    throw new ApiProblem("INTERNAL_ERROR", 500);
  }
  return { url: signed.data.signedUrl, fileName };
}

export async function replaceEmployeeDocument({
  supabase,
  storage,
  database,
  actorUserId,
  currentDocumentId,
  displayName,
  mimeType,
  content,
  issuedOn,
  expiresOn,
  idFactory = randomUUID,
}: {
  supabase: SupabaseClient<Database>;
  database: SupabaseClient<Database>;
  storage: DocumentStorage;
  actorUserId: string;
  currentDocumentId: string;
  displayName: string;
  mimeType: "application/pdf" | "image/jpeg" | "image/png";
  content: Uint8Array;
  issuedOn: string | null;
  expiresOn: string | null;
  idFactory?: () => string;
}) {
  const current = await supabase
    .from("employee_documents")
    .select("organization_id, employee_id, version")
    .eq("id", currentDocumentId)
    .maybeSingle();
  if (current.error) throw new ApiProblem("INTERNAL_ERROR", 500);
  if (!current.data) throw new ApiProblem("NOT_FOUND", 404);

  const newDocumentId = idFactory();
  const nextVersion = current.data.version + 1;
  const storagePath = `${current.data.organization_id}/${current.data.employee_id}/${newDocumentId}/${nextVersion}`;
  const bucket = storage.storage.from("employee-documents");
  const uploaded = await bucket.upload(storagePath, content, {
    contentType: mimeType,
    upsert: false,
  });
  if (uploaded.error) throw new ApiProblem("INTERNAL_ERROR", 500);

  const replaced = await database.rpc("replace_employee_document", {
    p_actor_user_id: actorUserId,
    p_current_document_id: currentDocumentId,
    p_new_document_id: newDocumentId,
    p_display_name: displayName,
    p_storage_path: storagePath,
    p_mime_type: mimeType,
    p_size_bytes: content.byteLength,
    p_issued_on: issuedOn,
    p_expires_on: expiresOn,
  });
  if (replaced.error) {
    await bucket.remove([storagePath]);
    throw mapDocumentError(replaced.error);
  }
  return replaced.data;
}

export function mapDocumentError(error: { code?: string }) {
  if (error.code === "42501") return new ApiProblem("FORBIDDEN", 403);
  if (error.code === "P0002") return new ApiProblem("NOT_FOUND", 404);
  if (error.code === "P0003") return new ApiProblem("RATE_LIMITED", 429);
  if (error.code === "22023") return new ApiProblem("INVALID_REQUEST", 400);
  if (error.code === "23505" || error.code === "23514") {
    return new ApiProblem("CONFLICT", 409);
  }
  return new ApiProblem("INTERNAL_ERROR", 500);
}

export async function listEmployeeDocuments(
  supabase: SupabaseClient<Database>,
  employeeId: string,
) {
  const { data, error } = await supabase
    .from("employee_documents")
    .select(
      "id, employee_id, document_type_id, display_name, mime_type, size_bytes, issued_on, expires_on, status, version, created_at, document_types(name)",
    )
    .eq("employee_id", employeeId)
    .order("created_at", { ascending: false });
  if (error) throw mapDocumentError(error);
  return data.map((row) => ({
    id: row.id,
    employeeId: row.employee_id,
    documentTypeId: row.document_type_id,
    documentTypeName: row.document_types?.name ?? "Belge",
    displayName: row.display_name,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    issuedOn: row.issued_on,
    expiresOn: row.expires_on,
    status: row.status,
    version: row.version,
    createdAt: row.created_at,
  }));
}
