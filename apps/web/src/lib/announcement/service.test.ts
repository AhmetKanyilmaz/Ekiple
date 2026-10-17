import type { CreateAnnouncementInput, Database } from "@workforce/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";

import { ApiProblem } from "../api/problem";
import {
  assertAnnouncementPublisher,
  mapAnnouncementError,
  mapAnnouncementRow,
  publishAnnouncement,
  withdrawAnnouncement,
} from "./service";

const announcementId = "a1700000-0000-4000-8000-000000000001";
const branchId = "a1400000-0000-4000-8000-000000000001";

const organizationInput: CreateAnnouncementInput = {
  title: "Genel duyuru",
  body: "Tüm çalışanlar için duyuru.",
  targetType: "ORGANIZATION",
  branchIds: [],
  expiresAt: null,
};

describe("announcement service", () => {
  it("publishes without accepting organization or actor identifiers", async () => {
    const rpc = vi
      .fn()
      .mockResolvedValue({ data: announcementId, error: null });

    await expect(
      publishAnnouncement(
        { rpc } as unknown as SupabaseClient<Database>,
        organizationInput,
      ),
    ).resolves.toBe(announcementId);
    expect(rpc).toHaveBeenCalledWith("publish_announcement", {
      p_title: organizationInput.title,
      p_body: organizationInput.body,
      p_target_type: "ORGANIZATION",
      p_branch_ids: [],
      p_expires_at: null,
    });
  });

  it("enforces server-derived role capabilities before publication", () => {
    expect(() =>
      assertAnnouncementPublisher("OWNER", organizationInput),
    ).not.toThrow();
    expect(() =>
      assertAnnouncementPublisher("MANAGER", organizationInput),
    ).toThrow(ApiProblem);
    expect(() =>
      assertAnnouncementPublisher("MANAGER", {
        ...organizationInput,
        targetType: "BRANCHES",
        branchIds: [branchId],
      }),
    ).not.toThrow();
    expect(() =>
      assertAnnouncementPublisher("EMPLOYEE", organizationInput),
    ).toThrow(ApiProblem);
  });

  it("maps database rows and includes management read counts", () => {
    expect(
      mapAnnouncementRow(
        {
          id: announcementId,
          title: "Duyuru",
          body: "Duyuru metni",
          target_type: "BRANCHES",
          published_at: "2026-10-17T09:00:00.000Z",
          expires_at: null,
          withdrawn_at: null,
          withdrawal_reason: null,
          announcement_branches: [{ branch_id: branchId }],
          announcement_recipients: [
            { read_at: null },
            { read_at: "2026-10-17T10:00:00.000Z" },
          ],
        },
        true,
        new Date("2026-10-17T11:00:00.000Z"),
      ),
    ).toMatchObject({
      id: announcementId,
      targetType: "BRANCHES",
      branchIds: [branchId],
      status: "CURRENT",
      recipientCount: 2,
      readCount: 1,
    });
  });

  it("withdraws with only the announcement id and reason", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });

    await expect(
      withdrawAnnouncement(
        { rpc } as unknown as SupabaseClient<Database>,
        announcementId,
        "Bilgi artık geçerli değil.",
      ),
    ).resolves.toBeUndefined();
    expect(rpc).toHaveBeenCalledWith("withdraw_announcement", {
      p_announcement_id: announcementId,
      p_reason: "Bilgi artık geçerli değil.",
    });
  });

  it.each([
    [{ code: "42501", message: "denied" }, "FORBIDDEN", 403],
    [{ code: "P0002", message: "missing" }, "NOT_FOUND", 404],
    [{ code: "22023", message: "invalid" }, "INVALID_REQUEST", 400],
    [{ code: "23514", message: "conflict" }, "CONFLICT", 409],
  ])(
    "maps database failures without leaking internals",
    (databaseError, code, status) => {
      const error = mapAnnouncementError(databaseError);
      expect(error).toBeInstanceOf(ApiProblem);
      expect(error.code).toBe(code);
      expect(error.status).toBe(status);
    },
  );
});
