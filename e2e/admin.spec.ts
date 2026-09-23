import { expect, test } from "@playwright/test";

test("owner can sign in and open core administration views", async ({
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
