import { expect, test } from "@playwright/test";

async function loginAsOwner(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("E-posta adresi").fill("owner@demo.local");
  await page.getByLabel("Parola").fill("CalisanDemo!2026");
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await page.waitForURL("**/dashboard");
}

test("dashboard shell exposes active navigation and stays inside a narrow viewport", async ({
  page,
}) => {
  await loginAsOwner(page);
  await expect(page.getByRole("link", { name: "Genel bakış" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  await page.setViewportSize({ width: 320, height: 800 });
  await page.getByRole("button", { name: "Yönetim menüsünü aç" }).click();
  await expect(
    page.getByRole("navigation", { name: "Yönetim menüsü" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});
