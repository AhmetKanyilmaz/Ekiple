import { describe, expect, it } from "vitest";

import {
  createAnnouncementSchema,
  withdrawAnnouncementSchema,
} from "./announcement";

const branchId = "a1000000-0000-4000-8000-000000000001";

describe("announcement contracts", () => {
  it("accepts organization and selected-branch audiences", () => {
    expect(
      createAnnouncementSchema.safeParse({
        title: "Bakım duyurusu",
        body: "Sistem bu akşam kısa süreli bakıma alınacak.",
        targetType: "ORGANIZATION",
        branchIds: [],
        expiresAt: null,
      }).success,
    ).toBe(true);

    expect(
      createAnnouncementSchema.safeParse({
        title: "Şube toplantısı",
        body: "Toplantı saat 17.00'de yapılacaktır.",
        targetType: "BRANCHES",
        branchIds: [branchId],
        expiresAt: null,
      }).success,
    ).toBe(true);
  });

  it("enforces title and body limits", () => {
    const input = {
      targetType: "ORGANIZATION",
      branchIds: [],
      expiresAt: null,
    } as const;

    expect(
      createAnnouncementSchema.safeParse({
        ...input,
        title: "A",
        body: "Geçerli gövde",
      }).success,
    ).toBe(false);
    expect(
      createAnnouncementSchema.safeParse({
        ...input,
        title: "A".repeat(161),
        body: "Geçerli gövde",
      }).success,
    ).toBe(false);
    expect(
      createAnnouncementSchema.safeParse({
        ...input,
        title: "Duyuru",
        body: "A",
      }).success,
    ).toBe(false);
    expect(
      createAnnouncementSchema.safeParse({
        ...input,
        title: "Duyuru",
        body: "A".repeat(5001),
      }).success,
    ).toBe(false);
  });

  it("requires exactly the branches appropriate for the target type", () => {
    const base = {
      title: "Duyuru",
      body: "Geçerli duyuru metni",
      expiresAt: null,
    };

    expect(
      createAnnouncementSchema.safeParse({
        ...base,
        targetType: "ORGANIZATION",
        branchIds: [branchId],
      }).success,
    ).toBe(false);
    expect(
      createAnnouncementSchema.safeParse({
        ...base,
        targetType: "BRANCHES",
        branchIds: [],
      }).success,
    ).toBe(false);
  });

  it("allows only a future expiry and a meaningful withdrawal reason", () => {
    const future = new Date(Date.now() + 60_000).toISOString();
    const past = new Date(Date.now() - 60_000).toISOString();
    const base = {
      title: "Duyuru",
      body: "Geçerli duyuru metni",
      targetType: "ORGANIZATION",
      branchIds: [],
    } as const;

    expect(
      createAnnouncementSchema.safeParse({ ...base, expiresAt: future })
        .success,
    ).toBe(true);
    expect(
      createAnnouncementSchema.safeParse({ ...base, expiresAt: past }).success,
    ).toBe(false);
    expect(
      withdrawAnnouncementSchema.safeParse({ reason: "Kısa" }).success,
    ).toBe(false);
    expect(
      withdrawAnnouncementSchema.safeParse({
        reason: "Yanlış bilgi yayınlandı.",
      }).success,
    ).toBe(true);
  });
});
