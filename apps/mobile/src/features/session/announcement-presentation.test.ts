import type { Announcement } from "@workforce/contracts";
import { describe, expect, it } from "vitest";

import {
  announcementAccessibilityLabel,
  announcementBodyText,
  announcementStatusLabel,
} from "./announcement-presentation";

const base: Announcement = {
  id: "a1700000-0000-4000-8000-000000000001",
  title: "Vardiya bilgilendirmesi",
  body: "Toplantı saat 09.00'da.",
  targetType: "ORGANIZATION",
  branchIds: [],
  publishedAt: "2026-10-17T08:00:00.000Z",
  expiresAt: null,
  withdrawnAt: null,
  withdrawalReason: null,
  status: "CURRENT",
  readAt: null,
};

describe("announcement presentation", () => {
  it("labels unread announcements accessibly", () => {
    expect(announcementAccessibilityLabel(base)).toBe(
      "Vardiya bilgilendirmesi, okunmadı, yayında",
    );
  });

  it("presents expiry and withdrawal states", () => {
    expect(announcementStatusLabel({ ...base, status: "EXPIRED" })).toBe(
      "Süresi doldu",
    );
    expect(announcementStatusLabel({ ...base, status: "WITHDRAWN" })).toBe(
      "Geri çekildi",
    );
  });

  it("keeps body content as plain text instead of interpreting markup", () => {
    expect(announcementBodyText("<strong>Güvenli</strong> & duyuru")).toBe(
      "<strong>Güvenli</strong> & duyuru",
    );
  });
});
