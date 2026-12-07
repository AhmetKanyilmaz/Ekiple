import type { Database } from "@workforce/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";

import {
  createDocumentDownload,
  replaceEmployeeDocument,
  uploadEmployeeDocument,
} from "./service";

const organizationId = "d1200000-0000-4000-8000-000000000001";
const employeeId = "d1500000-0000-4000-8000-000000000001";
const documentId = "d1800000-0000-4000-8000-000000000001";
const documentTypeId = "d1700000-0000-4000-8000-000000000001";
const actorUserId = "d1100000-0000-4000-8000-000000000001";

function storageDouble(
  options: { uploadError?: object; signedUrl?: string } = {},
) {
  const upload = vi
    .fn()
    .mockResolvedValue({ error: options.uploadError ?? null });
  const remove = vi.fn().mockResolvedValue({ error: null });
  const createSignedUrl = vi.fn().mockResolvedValue({
    data: { signedUrl: options.signedUrl ?? "https://files.example/signed" },
    error: null,
  });
  const from = vi.fn(() => ({ upload, remove, createSignedUrl }));
  return { client: { storage: { from } }, upload, remove, createSignedUrl };
}

describe("employee document service", () => {
  it("uploads to a server-generated tenant path and registers safe metadata", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: documentId, error: null });
    const storage = storageDouble();
    const content = new Uint8Array([1, 2, 3]);

    await expect(
      uploadEmployeeDocument({
        supabase: { rpc } as unknown as SupabaseClient<Database>,
        storage: storage.client,
        organizationId,
        actorUserId,
        employeeId,
        documentTypeId,
        displayName: "Sertifika.pdf",
        mimeType: "application/pdf",
        content,
        issuedOn: null,
        expiresOn: "2027-10-17",
        idFactory: () => documentId,
      }),
    ).resolves.toBe(documentId);

    const path = `${organizationId}/${employeeId}/${documentId}/1`;
    expect(storage.upload).toHaveBeenCalledWith(path, content, {
      contentType: "application/pdf",
      upsert: false,
    });
    expect(rpc).toHaveBeenCalledWith("create_employee_document", {
      p_actor_user_id: actorUserId,
      p_document_id: documentId,
      p_document_type_id: documentTypeId,
      p_employee_id: employeeId,
      p_display_name: "Sertifika.pdf",
      p_storage_path: path,
      p_mime_type: "application/pdf",
      p_size_bytes: 3,
      p_issued_on: null,
      p_expires_on: "2027-10-17",
    });
  });

  it("removes an uploaded object when metadata registration fails", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: null,
      error: { code: "42501", message: "denied" },
    });
    const storage = storageDouble();

    await expect(
      uploadEmployeeDocument({
        supabase: { rpc } as unknown as SupabaseClient<Database>,
        storage: storage.client,
        organizationId,
        actorUserId,
        employeeId,
        documentTypeId,
        displayName: "Sertifika.pdf",
        mimeType: "application/pdf",
        content: new Uint8Array([1]),
        issuedOn: null,
        expiresOn: null,
        idFactory: () => documentId,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(storage.remove).toHaveBeenCalledWith([
      `${organizationId}/${employeeId}/${documentId}/1`,
    ]);
  });

  it("authorizes immediately before creating a 60-second signed URL", async () => {
    const maybeSingle = vi.fn().mockResolvedValue({
      data: {
        storage_path: "private/path",
        display_name: "Belge",
        mime_type: "application/pdf",
      },
      error: null,
    });
    const eq = vi.fn(() => ({ maybeSingle }));
    const select = vi.fn(() => ({ eq }));
    const from = vi.fn(() => ({ select }));
    const storage = storageDouble();

    await expect(
      createDocumentDownload(
        { from } as unknown as SupabaseClient<Database>,
        storage.client,
        documentId,
      ),
    ).resolves.toEqual({
      url: "https://files.example/signed",
      fileName: "Belge.pdf",
    });
    expect(storage.createSignedUrl).toHaveBeenCalledWith("private/path", 60, {
      download: "Belge.pdf",
    });
  });

  it("creates an inline URL without forcing a download", async () => {
    const maybeSingle = vi
      .fn()
      .mockResolvedValue({
        data: {
          storage_path: "private/path",
          display_name: "Belge",
          mime_type: "application/pdf",
        },
        error: null,
      });
    const from = vi.fn(() => ({
      select: () => ({ eq: () => ({ maybeSingle }) }),
    }));
    const storage = storageDouble();
    await createDocumentDownload(
      { from } as unknown as SupabaseClient<Database>,
      storage.client,
      documentId,
      true,
    );
    expect(storage.createSignedUrl).toHaveBeenCalledWith(
      "private/path",
      60,
      undefined,
    );
  });

  it("replaces with the next version path and cleans up when the transaction fails", async () => {
    const maybeSingle = vi.fn().mockResolvedValue({
      data: {
        organization_id: organizationId,
        employee_id: employeeId,
        version: 4,
      },
      error: null,
    });
    const eqId = vi.fn(() => ({ maybeSingle }));
    const select = vi.fn(() => ({ eq: eqId }));
    const from = vi.fn(() => ({ select }));
    const rpc = vi
      .fn()
      .mockResolvedValue({ data: null, error: { code: "23505" } });
    const storage = storageDouble();
    const newId = "d1800000-0000-4000-8000-000000000005";

    await expect(
      replaceEmployeeDocument({
        supabase: { from, rpc } as unknown as SupabaseClient<Database>,
        database: { rpc } as unknown as SupabaseClient<Database>,
        storage: storage.client,
        actorUserId,
        currentDocumentId: documentId,
        displayName: "Yeni.pdf",
        mimeType: "application/pdf",
        content: new Uint8Array([1, 2]),
        issuedOn: null,
        expiresOn: null,
        idFactory: () => newId,
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    const path = `${organizationId}/${employeeId}/${newId}/5`;
    expect(storage.upload).toHaveBeenCalledWith(path, expect.any(Uint8Array), {
      contentType: "application/pdf",
      upsert: false,
    });
    expect(storage.remove).toHaveBeenCalledWith([path]);
  });
});
