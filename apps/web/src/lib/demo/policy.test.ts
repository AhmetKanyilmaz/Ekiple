import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  assertDemoOperationAllowed,
  getDemoPolicy,
  type DemoOperation,
} from "./policy";
import { getServerEnvironment } from "../env/server";

const ownerId = "d3000000-0000-4000-8000-000000001001";
const employeeId = "d3000000-0000-4000-8000-000000001002";
const restricted: DemoOperation[] = [
  "registration",
  "organization.bootstrap",
  "organization.delete",
  "owner.credentials",
  "owner.account.delete",
  "owner.membership.remove",
  "invite.deliver",
  "push.deliver",
];
const product: DemoOperation[] = [
  "employee.mutate",
  "branch.mutate",
  "manager.mutate",
  "shift.mutate",
  "leave.mutate",
  "correction.mutate",
  "document.mutate",
  "announcement.mutate",
  "qr.mutate",
  "report.mutate",
];

afterEach(() => vi.unstubAllEnvs());

function demo() {
  vi.stubEnv("DEMO_MODE", "true");
  vi.stubEnv("DEMO_OWNER_USER_ID", ownerId);
}

describe("shared demo policy", () => {
  it("defaults to normal mode and allows every operation without an owner setting", () => {
    vi.stubEnv("DEMO_MODE", undefined);
    vi.stubEnv("DEMO_OWNER_USER_ID", undefined);
    expect(getDemoPolicy()).toEqual({ enabled: false, shared: false });
    for (const operation of [...restricted, ...product]) {
      expect(() => assertDemoOperationAllowed(operation, {})).not.toThrow();
    }
  });

  it.each(restricted)(
    "rejects %s against the shared demo infrastructure",
    (operation) => {
      demo();
      expect(() =>
        assertDemoOperationAllowed(operation, {
          targetUserId: ownerId,
          remainingOwnerCount: 0,
        }),
      ).toThrow();
    },
  );

  it.each(product)("keeps %s usable in demo mode", (operation) => {
    demo();
    expect(() =>
      assertDemoOperationAllowed(operation, { targetUserId: ownerId }),
    ).not.toThrow();
  });

  it("allows employee activation credentials but never owner credentials", () => {
    demo();
    expect(() =>
      assertDemoOperationAllowed("owner.credentials", {
        targetUserId: employeeId,
      }),
    ).not.toThrow();
    expect(() =>
      assertDemoOperationAllowed("owner.account.delete", {
        targetUserId: employeeId,
      }),
    ).not.toThrow();
    expect(() => assertDemoOperationAllowed("owner.credentials", {})).toThrow();
  });

  it("protects the shared owner even with another owner, and rejects removal of a last owner", () => {
    demo();
    expect(() =>
      assertDemoOperationAllowed("owner.membership.remove", {
        targetUserId: ownerId,
        remainingOwnerCount: 1,
      }),
    ).toThrow();
    expect(() =>
      assertDemoOperationAllowed("owner.membership.remove", {
        targetUserId: employeeId,
        remainingOwnerCount: 0,
      }),
    ).toThrow();
    expect(() =>
      assertDemoOperationAllowed("owner.membership.remove", {
        targetUserId: employeeId,
        remainingOwnerCount: 1,
      }),
    ).not.toThrow();
  });

  it("rejects invalid demo configuration instead of silently turning protection off", () => {
    vi.stubEnv("DEMO_MODE", "TRUE");
    expect(() => getDemoPolicy()).toThrow();
    vi.stubEnv("DEMO_MODE", "true");
    vi.stubEnv("DEMO_OWNER_USER_ID", undefined);
    expect(() => getDemoPolicy()).toThrow();
    vi.stubEnv("DEMO_OWNER_USER_ID", "not-a-uuid");
    expect(() => getDemoPolicy()).toThrow();
  });

  it("requires a separate trusted server upstream in demo mode", () => {
    demo();
    vi.stubEnv("SUPABASE_SECRET_KEY", "server-only-test-key");
    vi.stubEnv("APP_URL", "https://demo.example.com");
    vi.stubEnv("QR_SIGNING_SECRET", "q".repeat(32));
    vi.stubEnv("SUPABASE_SERVER_URL", undefined);
    expect(() => getServerEnvironment()).toThrow();
    vi.stubEnv(
      "SUPABASE_SERVER_URL",
      "https://abcdefghijklmnopqrst.supabase.co",
    );
    expect(getServerEnvironment().SUPABASE_SERVER_URL).toBe(
      "https://abcdefghijklmnopqrst.supabase.co",
    );
    vi.stubEnv("SUPABASE_SERVER_URL", "https://attacker.example.com");
    expect(() => getServerEnvironment()).toThrow();
  });
});
