import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

// Set DEMO_E2E=true and DEMO_E2E_DISPOSABLE=true only for a local seeded demo.
// Pass the app's SUPABASE_PUBLIC_URL, SUPABASE_INTERNAL_URL and SUPABASE_SERVER_URL if used.
// Run pnpm e2e:demo: this owns a fresh localhost:3106 Next server and refuses reuse.
// Reset that local database before/after this suite using the demo seed workflow.
// Never invoke demo:reset here: that command is intentionally remote-only.
test.describe("demo mode", () => {
  test.beforeEach(async ({ baseURL, request }, testInfo) => {
    test.skip(
      process.env.DEMO_E2E !== "true",
      "Requires an explicitly configured disposable local demo (DEMO_E2E=true).",
    );
    // Must run before even the status preflight: localhost web alone is unsafe.
    const { assertFreshDemoE2EServer } =
      await import("../scripts/demo/e2e-server.mjs");
    assertFreshDemoE2EServer(baseURL, testInfo.config.webServer, process.env);
    const status = await request.get("/api/v1/demo/status");
    expect(status.ok()).toBe(true);
    expect(await status.json()).toMatchObject({ enabled: true, shared: true });
  });

  test("shows the notice on login and refuses registration", async ({
    page,
  }) => {
    await page.goto("/login");
    const notice = page.getByRole("status", {
      name: "Paylaşılan demo bilgisi",
    });
    await expect(notice).toContainText("Gerçek kişisel veri girmeyin");
    await expect(notice).toContainText("otomatik olarak sıfırlanmaz");
    await expect(notice.locator("time")).toHaveCount(0);
    const registration = await page.goto("/register");
    expect(registration?.status()).toBe(404);
    await expect(
      page.getByRole("button", { name: "Şirket hesabı oluştur" }),
    ).toHaveCount(0);
  });

  test("recovers safely from a failed status request", async ({ page }) => {
    await page.route("**/api/v1/demo/status", (route) =>
      route.fulfill({ status: 503, body: "private upstream details" }),
    );
    await page.goto("/login");
    await expect(
      page.getByRole("heading", { name: "Demo yenileniyor" }),
    ).toBeVisible();
    await expect(page.getByText("private upstream details")).toHaveCount(0);
    await page.unroute("**/api/v1/demo/status");
    await page.getByRole("button", { name: "Tekrar dene" }).click();
    await expect(page.getByRole("button", { name: "Giriş yap" })).toBeVisible();
  });

  test("shared OWNER creates an employee, assigns a manager, and plans a shift", async ({
    page,
  }) => {
    test.skip(
      !process.env.DEMO_E2E_OWNER_EMAIL || !process.env.DEMO_E2E_OWNER_PASSWORD,
      "Local shared OWNER credentials are required.",
    );
    const suffix = randomUUID().slice(0, 8);
    const employeeName = `Demo E2E ${suffix}`;
    const managerName = `Demo E2E Yönetici ${suffix}`;
    const branchName = `Demo E2E Şube ${suffix}`;
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Istanbul",
    }).format(new Date());

    await page.goto("/login");
    await page
      .getByLabel("E-posta adresi")
      .fill(process.env.DEMO_E2E_OWNER_EMAIL!);
    await page
      .getByLabel("Parola", { exact: true })
      .fill(process.env.DEMO_E2E_OWNER_PASSWORD!);
    await page.getByRole("button", { name: "Giriş yap" }).click();
    await page.waitForURL("**/dashboard");
    await expect(
      page.locator("aside").getByText("İşletme sahibi", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("status", { name: "Paylaşılan demo bilgisi" }),
    ).toBeVisible();

    // Unique records keep this run separate from the shared fixture assignments.
    const branch = await page.request.post("/api/v1/branches", {
      data: { name: branchName },
    });
    expect(branch.status()).toBe(201);
    const { data: createdBranch } = await branch.json();
    await page.getByRole("link", { name: "Çalışanlar", exact: true }).click();
    await page.getByRole("button", { name: "Yeni çalışan" }).click();
    await page.getByLabel("Ad soyad", { exact: true }).fill(employeeName);
    await page.getByLabel("Personel numarası").fill(`DE2E-${suffix}`);
    await page
      .getByLabel("E-posta", { exact: true })
      .fill(`demo-e2e-${suffix}@workforce-demo.invalid`);
    await page.getByLabel("İşe başlangıç").fill(today);
    await page
      .getByLabel("Şube", { exact: true })
      .selectOption({ label: branchName });
    await page.getByRole("button", { name: "Çalışanı kaydet" }).click();
    const employeeActivation = page.getByRole("dialog", {
      name: employeeName,
      exact: true,
    });
    await expect(employeeActivation).toBeVisible();
    await employeeActivation
      .getByRole("button", { name: "Pencereyi kapat" })
      .click();
    await expect(employeeActivation).toHaveCount(0);
    await expect(
      page.getByRole("article").filter({ hasText: employeeName }),
    ).toBeVisible();

    // Seed managers have memberships but no employee rows. Create a unique
    // employee without the form's automatic EMPLOYEE activation, then use the
    // actual manager QR workflow and complete its synthetic activation.
    const managerEmployee = await page.request.post("/api/v1/employees", {
      data: {
        primaryBranchId: createdBranch.id,
        fullName: managerName,
        employeeNumber: `DMGR-${suffix}`,
        email: `demo-manager-${suffix}@workforce-demo.invalid`,
        employmentStartDate: today,
      },
    });
    expect(managerEmployee.status()).toBe(201);
    const { data: createdManager } = await managerEmployee.json();
    await page.reload();
    const manager = page.getByRole("article").filter({
      has: page.getByRole("heading", { name: managerName, exact: true }),
    });
    const activationResponse = page.waitForResponse(
      (response) =>
        response
          .url()
          .endsWith(`/api/v1/employees/${createdManager.id}/activation`) &&
        response.request().method() === "POST",
    );
    await manager.getByRole("button", { name: "Yönetici QR'ı" }).click();
    const activationResult = await activationResponse;
    expect(activationResult.status()).toBe(201);
    const { data: managerActivation } = await activationResult.json();
    const { token } = JSON.parse(managerActivation.qrPayload);
    const activated = await page.request.post(
      "/api/v1/employee-activations/complete",
      { data: { token, password: `DemoLocal!${suffix}2026` } },
    );
    expect(activated.ok()).toBe(true);
    const managerDialog = page.getByRole("dialog", {
      name: managerName,
      exact: true,
    });
    await managerDialog
      .getByRole("button", { name: "Pencereyi kapat" })
      .click();
    await expect(managerDialog).toHaveCount(0);
    await page.reload();
    await manager.getByRole("button", { name: "Şube yetkisi ver" }).click();
    await manager
      .getByLabel("Şube", { exact: true })
      .selectOption({ label: branchName });
    await manager.getByLabel("Başlangıç", { exact: true }).fill(today);
    await manager.getByRole("button", { name: "Kaydet", exact: true }).click();
    await expect(manager).toContainText(`Yönetici: ${branchName}`);

    await page
      .getByRole("link", { name: "Vardiya planı", exact: true })
      .click();
    await page.getByRole("button", { name: "Vardiya ata" }).click();
    const form = page.locator("form").filter({
      has: page.getByRole("heading", { name: "Toplu vardiya atama" }),
    });
    await form
      .getByRole("checkbox", { name: new RegExp(employeeName) })
      .check();
    await form
      .getByLabel("Şube", { exact: true })
      .selectOption({ label: branchName });
    await form.getByLabel("Tarih", { exact: true }).fill(today);
    await form.getByLabel("Özel başlangıç").fill("09:00");
    await form.getByLabel("Özel bitiş").fill("17:00");
    await form.getByRole("button", { name: "Vardiyaları oluştur" }).click();
    await expect(
      page.getByRole("region", { name: "Vardiya takvimi" }),
    ).toContainText(employeeName);
    await expect(
      page.getByRole("status", { name: "Paylaşılan demo bilgisi" }),
    ).toBeVisible();
  });
});
