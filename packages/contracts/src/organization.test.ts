import { describe, expect, it } from "vitest";

import {
  createOwnerOrganizationSchema,
  installationBootstrapSchema,
  ownerSignUpSchema,
} from "./organization";

describe("owner organization registration contracts", () => {
  const validRegistration = {
    organizationName: "  Örnek İşletme  ",
    fullName: "  Ayşe Yılmaz  ",
    email: "  OWNER@EXAMPLE.COM  ",
    password: "StrongPass!2026",
    passwordConfirmation: "StrongPass!2026",
  };

  it("normalizes owner registration fields", () => {
    expect(ownerSignUpSchema.parse(validRegistration)).toMatchObject({
      organizationName: "Örnek İşletme",
      fullName: "Ayşe Yılmaz",
      email: "owner@example.com",
    });
  });

  it("requires a strong matching password", () => {
    expect(
      ownerSignUpSchema.safeParse({
        ...validRegistration,
        passwordConfirmation: "Different!2026",
      }).success,
    ).toBe(false);
    expect(
      ownerSignUpSchema.safeParse({
        ...validRegistration,
        password: "weakpassword",
        passwordConfirmation: "weakpassword",
      }).success,
    ).toBe(false);
  });

  it("rejects client-supplied ownership and tenant identifiers", () => {
    expect(
      createOwnerOrganizationSchema.safeParse({
        organizationName: "Örnek İşletme",
        role: "OWNER",
        organizationId: "00000000-0000-4000-8000-000000000001",
        userId: "00000000-0000-4000-8000-000000000002",
      }).success,
    ).toBe(false);
  });
});

describe("installation bootstrap contract", () => {
  const validInput = {
    token: "a".repeat(43),
    organizationName: "Example Cafe",
    fullName: "Owner Name",
    email: " OWNER@EXAMPLE.COM ",
    password: "StrongPass!2026",
    passwordConfirmation: "StrongPass!2026",
  };

  it("normalizes the email and accepts a 32-byte base64url token", () => {
    expect(installationBootstrapSchema.parse(validInput)).toMatchObject({
      token: "a".repeat(43),
      email: "owner@example.com",
    });
  });

  it("rejects mismatched passwords, malformed tokens, and extra fields", () => {
    expect(
      installationBootstrapSchema.safeParse({
        ...validInput,
        passwordConfirmation: "Different!2026",
      }).success,
    ).toBe(false);
    expect(
      installationBootstrapSchema.safeParse({ ...validInput, token: "short" })
        .success,
    ).toBe(false);
    expect(
      installationBootstrapSchema.safeParse({
        ...validInput,
        organizationId: "00000000-0000-4000-8000-000000000001",
      }).success,
    ).toBe(false);
  });
});
