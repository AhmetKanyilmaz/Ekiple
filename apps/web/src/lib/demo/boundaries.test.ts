import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  requestClient,
  loadAuthorizationRequest,
  createAdminClient,
  getEmployee,
  rpc,
  adminAuth,
} = vi.hoisted(() => ({
  requestClient: vi.fn(),
  loadAuthorizationRequest: vi.fn(),
  createAdminClient: vi.fn(),
  getEmployee: vi.fn(),
  rpc: vi.fn(),
  adminAuth: {
    inviteUserByEmail: vi.fn(),
    createUser: vi.fn(),
    deleteUser: vi.fn(),
    updateUserById: vi.fn(),
  },
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/request-client", () => ({
  createAuthenticatedRequestClient: requestClient,
}));
vi.mock("@/lib/auth/authorization-context", () => ({
  loadAuthorizationRequest,
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient }));
vi.mock("@/lib/workforce/employee", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/workforce/employee")>()),
  getEmployee,
}));

import { POST as bootstrap } from "@/app/api/v1/organizations/bootstrap/route";
import { POST as invite } from "@/app/api/v1/employees/[employeeId]/invite/route";
import { POST as activation } from "@/app/api/v1/employees/[employeeId]/activation/route";

const employeeId = "d3000000-0000-4000-8000-000000002001";
const context = { params: Promise.resolve({ employeeId }) };
const body = () =>
  new Request("https://demo.example.com/api/v1/employees/invite", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ role: "EMPLOYEE" }),
  });

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("DEMO_MODE", "true");
  vi.stubEnv("DEMO_OWNER_USER_ID", "d3000000-0000-4000-8000-000000001001");
  vi.stubEnv("SUPABASE_SERVER_URL", "https://abcdefghijklmnopqrst.supabase.co");
  vi.stubEnv("SUPABASE_SECRET_KEY", "server-key");
  vi.stubEnv("APP_URL", "https://demo.example.com");
  vi.stubEnv("QR_SIGNING_SECRET", "q".repeat(32));
  loadAuthorizationRequest.mockResolvedValue({
    supabase: { rpc },
    authorizationContext: {
      membership: { role: "OWNER" },
      organization: { id: "d3000000-0000-4000-8000-000000000001" },
    },
  });
  createAdminClient.mockReturnValue({ auth: { admin: adminAuth } });
  getEmployee.mockResolvedValue({
    id: employeeId,
    email: "person@example.com",
    fullName: "Demo Employee",
    status: "ACTIVE",
    membership: null,
  });
  rpc.mockResolvedValue({ data: "new-org", error: null });
  requestClient.mockResolvedValue({ supabase: { rpc } });
  adminAuth.inviteUserByEmail.mockResolvedValue({
    data: { user: { id: "new-user" } },
    error: null,
  });
  adminAuth.createUser.mockResolvedValue({
    data: { user: { id: "new-user" } },
    error: null,
  });
});
afterEach(() => vi.unstubAllEnvs());

describe("demo server boundaries", () => {
  it("rejects bootstrap before auth, parsing, or database effects", async () => {
    const response = await bootstrap(
      new Request("https://demo.example.com/api/v1/organizations/bootstrap", {
        method: "POST",
        body: "malformed",
      }),
    );
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe("REGISTRATION_DISABLED");
    expect(requestClient).not.toHaveBeenCalled();
  });

  it("closes normal company bootstrap outside the installation setup link", async () => {
    vi.stubEnv("DEMO_MODE", "false");
    const response = await bootstrap(
      new Request("https://demo.example.com/api/v1/organizations/bootstrap", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ organizationName: "New Company" }),
      }),
    );
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe("REGISTRATION_DISABLED");
    expect(requestClient).not.toHaveBeenCalled();
  });

  it("never sends invite email in demo mode", async () => {
    const response = await invite(body(), context);
    expect(response.status).toBe(403);
    expect(adminAuth.inviteUserByEmail).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("preserves normal email invites", async () => {
    vi.stubEnv("DEMO_MODE", "false");
    const response = await invite(body(), context);
    expect(response.status).toBe(201);
    expect(adminAuth.inviteUserByEmail).toHaveBeenCalledWith(
      "person@example.com",
      expect.any(Object),
    );
  });

  it("allows QR activation for a demo employee with a regular email without sending an invite", async () => {
    const response = await activation(body(), context);
    expect(response.status).toBe(201);
    expect(adminAuth.createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "person@example.com",
        email_confirm: false,
      }),
    );
    expect(adminAuth.inviteUserByEmail).not.toHaveBeenCalled();
  });

  it("keeps synthetic QR activation usable and marks its Auth account for reset", async () => {
    getEmployee.mockResolvedValue({
      id: employeeId,
      email: "employee@workforce-demo.invalid",
      fullName: "Demo Employee",
      status: "ACTIVE",
      membership: null,
    });
    const response = await activation(body(), context);
    expect(response.status).toBe(201);
    const result = (await response.json()).data;
    expect(JSON.parse(result.qrPayload).type).toBe(
      "WORKFORCE_EMPLOYEE_ACTIVATION",
    );
    expect(adminAuth.createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "employee@workforce-demo.invalid",
        email_confirm: false,
        app_metadata: {
          demo_managed: true,
          demo_organization_id: "d3000000-0000-4000-8000-000000000001",
        },
      }),
    );
    expect(adminAuth.inviteUserByEmail).not.toHaveBeenCalled();
  });
});
