import { afterEach, describe, expect, it, vi } from "vitest";

const { createAdminClient } = vi.hoisted(() => ({
  createAdminClient: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient }));
vi.mock("@/lib/qr/rate-limit", () => ({
  enforceRateLimit: async () => {},
  requestNetworkKey: () => "test",
}));

import { POST } from "./route";

const ownerId = "d3000000-0000-4000-8000-000000001001";
afterEach(() => vi.unstubAllEnvs());

describe("demo activation completion", () => {
  it.each([
    [ownerId, 403],
    ["d3000000-0000-4000-8000-000000001002", 200],
  ])(
    "protects the configured owner while preserving employee activation: %s",
    async (userId, status) => {
      vi.stubEnv("DEMO_MODE", "true");
      vi.stubEnv("DEMO_OWNER_USER_ID", ownerId);
      const updateUserById = vi.fn().mockResolvedValue({
        data: { user: { email: "employee@workforce-demo.invalid" } },
        error: null,
      });
      const writes: { table: string; value: unknown }[] = [];
      createAdminClient.mockReturnValue({
        auth: { admin: { updateUserById } },
        from(table: string) {
          const query = {
            update(value: unknown) {
              writes.push({ table, value });
              return query;
            },
            select() {
              return query;
            },
            eq() {
              return query;
            },
            is() {
              return query;
            },
            gt() {
              return query;
            },
            or() {
              return query;
            },
            async maybeSingle() {
              const data =
                table === "employee_activation_tokens"
                  ? {
                      id: "token-id",
                      employee_id: "employee-id",
                      user_id: userId,
                    }
                  : table === "employees"
                    ? { status: "ACTIVE", membership_id: "membership-id" }
                    : { status: "INVITED", user_id: userId };
              return { data, error: null };
            },
          };
          return query;
        },
      });
      const response = await POST(
        new Request(
          "https://demo.example.com/api/v1/employee-activations/complete",
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              token: "t".repeat(43),
              password: "Synthetic-Password-123!",
            }),
          },
        ),
      );
      expect(response.status).toBe(status);
      if (status === 403) {
        expect(updateUserById).not.toHaveBeenCalled();
        expect(writes).toContainEqual({
          table: "employee_activation_tokens",
          value: { claimed_at: null, claim_hash: null },
        });
      } else {
        expect((await response.json()).data.email).toBe(
          "employee@workforce-demo.invalid",
        );
        expect(updateUserById).toHaveBeenCalledWith(userId, {
          password: "Synthetic-Password-123!",
          email_confirm: true,
        });
      }
    },
  );
});
