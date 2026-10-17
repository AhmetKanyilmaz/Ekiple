import { expect, test } from "@playwright/test";

test("owner can publish and withdraw an organization announcement", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("E-posta adresi").fill("owner@demo.local");
  await page.getByLabel("Parola").fill("CalisanDemo!2026");
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await page.waitForURL("**/dashboard", { timeout: 20_000 });
  await page.getByRole("link", { name: "Duyurular" }).click();

  const title = `E2E Duyuru ${Date.now()}`;
  await page.getByLabel("Duyuru başlığı").fill(title);
  await page.getByLabel("Duyuru metni").fill("Tüm ekip için E2E duyuru metni.");
  await page.getByLabel("Tüm organizasyon").check();
  await page.getByRole("button", { name: "Yayını gözden geçir" }).click();
  await expect(
    page.getByText("Tüm aktif çalışanlar", { exact: true }).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Şimdi yayınla" }).click();
  await expect(page.getByText(title, { exact: true })).toBeVisible();
  const announcement = page.getByRole("article").filter({ hasText: title });
  await expect(announcement.getByText(/0 \/ \d+ okundu/)).toBeVisible();
  await announcement.getByRole("button", { name: "Geri çek" }).click();
  await announcement
    .getByLabel("Geri çekme gerekçesi")
    .fill("E2E testi tamamlandığı için geri çekildi.");
  await announcement
    .getByRole("button", { name: "Geri çekmeyi onayla" })
    .click();
  await expect(
    announcement.getByText("Geri çekildi", { exact: true }),
  ).toBeVisible();
});

test("manager sees only authorized branch targeting and cannot withdraw", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("E-posta adresi").fill("manager@demo.local");
  await page.getByLabel("Parola").fill("CalisanDemo!2026");
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await page.waitForURL("**/dashboard", { timeout: 20_000 });
  await page.getByRole("link", { name: "Duyurular" }).click();

  await expect(page.getByLabel("Tüm organizasyon")).toHaveCount(0);
  const branchTarget = page.getByRole("checkbox", { name: "Merkez Şube" });
  await expect(branchTarget).toBeVisible();

  const title = `E2E Manager Duyuru ${Date.now()}`;
  await page.getByLabel("Duyuru başlığı").fill(title);
  await page.getByLabel("Duyuru metni").fill("Yetkili şube için duyuru metni.");
  await branchTarget.check();
  await page
    .getByLabel("Gösterim bitişi (isteğe bağlı)")
    .fill(new Date(Date.now() + 86_400_000).toISOString().slice(0, 16));
  await page.getByRole("button", { name: "Yayını gözden geçir" }).click();
  await page.getByRole("button", { name: "Şimdi yayınla" }).click();

  const announcement = page.getByRole("article").filter({ hasText: title });
  await expect(announcement).toBeVisible();
  await expect(announcement.getByText(/tarihinde sona erer/)).toBeVisible();
  await expect(
    announcement.getByRole("button", { name: "Geri çek" }),
  ).toHaveCount(0);
});

test("publication network failure keeps the draft and unlocks retry", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("E-posta adresi").fill("owner@demo.local");
  await page.getByLabel("Parola").fill("CalisanDemo!2026");
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await page.waitForURL("**/dashboard", { timeout: 20_000 });
  await page.getByRole("link", { name: "Duyurular" }).click();

  await page.route("**/api/v1/announcements", (route) => route.abort());
  await page.getByLabel("Duyuru başlığı").fill("Korunan taslak");
  await page.getByLabel("Duyuru metni").fill("Ağ hatasında kaybolmamalı.");
  await page.getByRole("button", { name: "Yayını gözden geçir" }).click();
  await page.getByRole("button", { name: "Şimdi yayınla" }).click();

  await expect(page.getByRole("status")).toContainText("bağlantı");
  await expect(page.getByLabel("Duyuru başlığı")).toHaveValue("Korunan taslak");
  await expect(
    page.getByRole("button", { name: "Şimdi yayınla" }),
  ).toBeEnabled();
});
