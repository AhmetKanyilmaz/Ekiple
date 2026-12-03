import { expect, test } from "@playwright/test";

async function login(page: import("@playwright/test").Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("E-posta adresi").fill(email);
  await page.getByLabel("Parola").fill("CalisanDemo!2026");
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await page.waitForURL("**/dashboard");
}

test("owner opens the operations center from overview and filters the queue", async ({
  page,
}) => {
  await login(page, "owner@demo.local");
  await expect(
    page.getByRole("link", { name: "Operasyon merkezini aç" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Operasyon merkezini aç" }).click();

  await expect(
    page.getByRole("heading", { name: "Operasyon merkezi", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Açık operasyon özeti" }),
  ).toBeVisible();
  await expect(page.getByLabel("Konu")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Puantaj ve raporlar" }),
  ).toBeVisible();

  await page.setViewportSize({ width: 320, height: 800 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});

test("manager can open operations while employee direct access returns to overview", async ({
  browser,
}) => {
  const managerContext = await browser.newContext({
    baseURL: "http://127.0.0.1:3000",
  });
  const managerPage = await managerContext.newPage();
  await login(managerPage, "manager@demo.local");
  await managerPage.goto("/dashboard/operations");
  await expect(
    managerPage.getByRole("heading", {
      name: "Operasyon merkezi",
      exact: true,
    }),
  ).toBeVisible();
  await managerContext.close();

  const employeeContext = await browser.newContext({
    baseURL: "http://127.0.0.1:3000",
  });
  const employeePage = await employeeContext.newPage();
  await login(employeePage, "employee@demo.local");
  await employeePage.goto("/dashboard/operations");
  await employeePage.waitForURL("**/dashboard");
  await expect(
    employeePage.getByRole("heading", {
      name: "Operasyon merkezi",
      exact: true,
    }),
  ).toHaveCount(0);
  await employeeContext.close();
});
