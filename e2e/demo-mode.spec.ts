import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

// Opt in only against a disposable, locally hosted seeded demo + gateway.
// Reset that local database before/after this suite using the demo seed workflow.
// Never invoke demo:reset here: that command is intentionally remote-only.
test.describe("demo mode", () => {
  test.beforeEach(async ({ baseURL, request }) => {
    test.skip(
      process.env.DEMO_E2E !== "true",
      "Requires an explicitly configured disposable local demo (DEMO_E2E=true).",
    );
    expect(["127.0.0.1", "localhost", "[::1]"]).toContain(
      new URL(baseURL!).hostname,
    );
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
    await expect(notice.locator("time")).toBeVisible();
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

    // A unique branch avoids overlapping assignments on the shared seed manager.
    const branch = await page.request.post("/api/v1/branches", {
      data: { name: branchName },
    });
    expect(branch.status()).toBe(201);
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
    await expect(
      page.getByRole("article").filter({ hasText: employeeName }),
    ).toBeVisible();

    const manager = page.getByRole("article").filter({ hasText: "Ece Kaya" });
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
