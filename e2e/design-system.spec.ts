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
  const menuButton = page.getByRole("button", {
    name: "Yönetim menüsünü aç",
  });
  await expect(menuButton).toHaveAttribute("aria-expanded", "false");
  await expect(menuButton).toHaveAttribute(
    "aria-controls",
    "mobile-dashboard-menu",
  );
  await menuButton.click();
  await expect(
    page.getByRole("navigation", { name: "Yönetim menüsü" }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Yönetim menüsü" })
      .getByRole("link")
      .first(),
  ).toBeFocused();
  await expect(page.locator("main")).toHaveAttribute("inert", "");
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Yönetim menüsünü aç" }),
  ).toBeFocused();
  await page.getByRole("button", { name: "Yönetim menüsünü aç" }).click();
  await page
    .getByTestId("mobile-menu-backdrop")
    .click({ position: { x: 1, y: 1 } });
  await expect(
    page.getByRole("button", { name: "Yönetim menüsünü aç" }),
  ).toBeFocused();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});

test("overview presents one operational summary and accessible exception links", async ({
  page,
}) => {
  await loginAsOwner(page);
  await expect(
    page.getByRole("region", { name: "Bugünün operasyonu" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Plansız girişleri gör" }),
  ).toBeVisible();
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("disables page entrance animation", async ({ page }) => {
    await loginAsOwner(page);
    const duration = await page
      .locator("main")
      .evaluate((element) => getComputedStyle(element).animationDuration);
    expect(duration).toBe("0s");
  });
});

test("authentication surfaces fit a 320px viewport", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/login");
  await expect(
    page.getByRole("heading", { name: "Hoş geldiniz" }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: "Çalışan Yönetimi" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);

  await page.goto("/register");
  await expect(page.locator("form")).toHaveAttribute("method", "post");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});
