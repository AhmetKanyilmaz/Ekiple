import type { CreateAnnouncementInput, Database } from "@workforce/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";

import { ApiProblem } from "../api/problem";
import {
  assertAnnouncementPublisher,
  mapAnnouncementError,
  mapManagedAnnouncementRow,
  listAnnouncements,
  projectEmployeeAnnouncementFeed,
  publishAnnouncement,
  markAnnouncementRead,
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

  it("maps aggregate management counts without depending on embedded recipient rows", () => {
    expect(
      mapManagedAnnouncementRow(
        {
          id: announcementId,
          title: "Duyuru",
          body: "Duyuru metni",
          target_type: "BRANCHES",
          published_at: "2026-10-17T09:00:00.000Z",
          expires_at: null,
          withdrawn_at: null,
          withdrawal_reason: null,
          branch_ids: [branchId],
          recipient_count: 1501,
          read_count: 1200,
        },
        new Date("2026-10-17T11:00:00.000Z"),
      ),
    ).toMatchObject({
      id: announcementId,
      targetType: "BRANCHES",
      branchIds: [branchId],
      status: "CURRENT",
      recipientCount: 1501,
      readCount: 1200,
    });
  });

  it("loads management reporting through the aggregate RPC", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: [
        {
          id: announcementId,
          title: "Duyuru",
          body: "Duyuru metni",
          target_type: "ORGANIZATION",
          published_at: "2026-10-17T09:00:00.000Z",
          expires_at: null,
          withdrawn_at: null,
          withdrawal_reason: null,
          branch_ids: [],
          recipient_count: 1501,
          read_count: 1200,
        },
      ],
      error: null,
    });

    await expect(
      listAnnouncements(
        { rpc } as unknown as SupabaseClient<Database>,
        "OWNER",
      ),
    ).resolves.toMatchObject([{ recipientCount: 1501, readCount: 1200 }]);
    expect(rpc).toHaveBeenCalledWith("list_managed_announcements", {
      p_announcement_id: null,
    });
  });

  it("orders the current employee feed unread-first and excludes the expiry boundary", () => {
    const now = new Date("2026-10-17T11:00:00.000Z");
    const makeRow = (
      id: string,
      publishedAt: string,
      readAt: string | null,
      expiresAt: string | null = null,
      withdrawnAt: string | null = null,
    ) => ({
      id,
      title: "Duyuru",
      body: "Duyuru metni",
      target_type: "ORGANIZATION" as const,
      published_at: publishedAt,
      expires_at: expiresAt,
      withdrawn_at: withdrawnAt,
      withdrawal_reason: withdrawnAt ? "Bilgi geri çekildi." : null,
      announcement_branches: [],
      announcement_recipients: [{ read_at: readAt }],
    });

    const current = projectEmployeeAnnouncementFeed(
      [
        makeRow(
          "a1700000-0000-4000-8000-000000000011",
          "2026-10-17T10:30:00.000Z",
          "2026-10-17T10:45:00.000Z",
        ),
        makeRow(
          "a1700000-0000-4000-8000-000000000012",
          "2026-10-17T09:00:00.000Z",
          null,
        ),
        makeRow(
          "a1700000-0000-4000-8000-000000000013",
          "2026-10-17T08:00:00.000Z",
          null,
          now.toISOString(),
        ),
        makeRow(
          "a1700000-0000-4000-8000-000000000014",
          "2026-10-17T07:00:00.000Z",
          null,
          null,
          "2026-10-17T10:00:00.000Z",
        ),
      ],
      false,
      now,
    );

    expect(current.map((item) => item.id)).toEqual([
      "a1700000-0000-4000-8000-000000000012",
      "a1700000-0000-4000-8000-000000000011",
    ]);
    expect(current[0]?.readAt).toBeNull();

    const history = projectEmployeeAnnouncementFeed(
      [
        makeRow(
          "a1700000-0000-4000-8000-000000000013",
          "2026-10-17T08:00:00.000Z",
          null,
          now.toISOString(),
        ),
        makeRow(
          "a1700000-0000-4000-8000-000000000014",
          "2026-10-17T07:00:00.000Z",
          null,
          null,
          "2026-10-17T10:00:00.000Z",
        ),
      ],
      true,
      now,
    );
    expect(history.map((item) => item.status)).toEqual([
      "EXPIRED",
      "WITHDRAWN",
    ]);
  });

  it("marks reads through the recipient-scoped RPC", async () => {
    const firstReadAt = "2026-10-17T11:00:00.000Z";
    const rpc = vi.fn().mockResolvedValue({ data: firstReadAt, error: null });

    await expect(
      markAnnouncementRead(
        { rpc } as unknown as SupabaseClient<Database>,
        announcementId,
      ),
    ).resolves.toBe(firstReadAt);
    expect(rpc).toHaveBeenCalledWith("mark_announcement_read", {
      p_announcement_id: announcementId,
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
    [{ code: "P0003", message: "limited" }, "RATE_LIMITED", 429],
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
