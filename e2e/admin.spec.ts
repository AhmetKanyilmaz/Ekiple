import { expect, test } from "@playwright/test";

test("owner can activate an employee and open core administration views", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("E-posta adresi").fill("owner@demo.local");
  await page.getByLabel("Parola").fill("CalisanDemo!2026");
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await page.waitForURL("**/dashboard", { timeout: 20_000 });

  await expect(
    page.getByRole("heading", { name: "Genel bakış" }),
  ).toBeVisible();
  await expect(page.getByText("BUGÜN · CANLI OPERASYON")).toBeVisible();

  const suffix = Date.now().toString();
  const employeeName = "E2E Aktivasyon " + suffix;
  const employeeEmail = "e2e-activation-" + suffix + "@demo.local";
  const password = "E2eActivation!2026";
  const createResponse = await page.request.post("/api/v1/employees", {
    data: {
      primaryBranchId: "40000000-0000-4000-8000-000000000001",
      fullName: employeeName,
      employeeNumber: "E2E-" + suffix,
      email: employeeEmail,
      phone: "",
      jobTitle: "Test Çalışanı",
      employmentStartDate: "2026-09-23",
    },
  });
  expect(createResponse.ok()).toBe(true);

  await page.getByRole("link", { name: "Çalışanlar" }).click();
  const activationEmployee = page
    .getByRole("article")
    .filter({ hasText: employeeName });
  const activationResponsePromise = page.waitForResponse(
    (response) =>
      response.url().includes("/activation") &&
      response.request().method() === "POST",
  );
  await activationEmployee
    .getByRole("button", { name: "Aktivasyon QR'ı" })
    .click();
  const activationResponse = await activationResponsePromise;
  expect(activationResponse.status()).toBe(201);
  const activationBody = (await activationResponse.json()) as {
    data: { qrPayload: string };
  };
  const activationPayload = JSON.parse(activationBody.data.qrPayload) as {
    token: string;
  };

  const activationDialog = page.getByRole("dialog", { name: employeeName });
  await expect(activationDialog).toBeVisible();
  await expect(
    activationDialog.getByRole("img", { name: /aktivasyon QR kodu/ }),
  ).toBeVisible();

  const completeResponse = await page.request.post(
    "/api/v1/employee-activations/complete",
    { data: { token: activationPayload.token, password } },
  );
  expect(completeResponse.ok()).toBe(true);
  const replayResponse = await page.request.post(
    "/api/v1/employee-activations/complete",
    { data: { token: activationPayload.token, password } },
  );
  expect(replayResponse.status()).toBe(400);
  await activationDialog
    .getByRole("button", { name: "Pencereyi kapat" })
    .click();

  await page.getByRole("link", { name: "Vardiya planı" }).click();
  await expect(
    page.getByRole("heading", { name: "Vardiya planı" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "QR ekranları" }).click();
  await expect(
    page.getByRole("heading", { name: "QR ekranları" }),
  ).toBeVisible();
  await expect(page.getByText("Personel Girişi")).toBeVisible();

  await page.getByRole("link", { name: "Raporlar" }).click();
  await expect(
    page.getByRole("heading", { name: "Devam raporları" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "CSV indir" })).toBeVisible();
});

test("employee web session stays scoped to employee navigation", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("E-posta adresi").fill("employee@demo.local");
  await page.getByLabel("Parola").fill("CalisanDemo!2026");
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await page.waitForURL("**/dashboard", { timeout: 20_000 });

  await expect(page.getByText("ÇALIŞAN HESABI")).toBeVisible();
  await expect(page.getByRole("link", { name: "Şubeler" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Bildirimler" })).toBeVisible();
});
