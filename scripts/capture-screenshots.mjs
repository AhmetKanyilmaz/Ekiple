import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const baseUrl = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000";
await mkdir("docs/screenshots", { recursive: true });
const browser = await chromium.launch();
const desktop = await browser.newPage({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
});
const mobile = await browser.newPage({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 1,
});

async function settle(page) {
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  await page.waitForTimeout(500);
}

await mobile.goto(`${baseUrl}/login`);
await mobile.getByRole("heading", { name: "Hoş geldiniz" }).waitFor();
await settle(mobile);
await mobile.screenshot({
  path: "docs/screenshots/login-mobile.png",
  fullPage: true,
});

async function login(page) {
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel("E-posta adresi").fill("owner@demo.local");
  await page.getByLabel("Parola").fill("CalisanDemo!2026");
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await page.waitForURL("**/dashboard", { timeout: 20_000 });
  await page.getByRole("heading", { name: "Genel bakış" }).waitFor();
}

await login(desktop);
await settle(desktop);
await desktop.screenshot({
  path: "docs/screenshots/dashboard.png",
  fullPage: true,
});

for (const [path, heading, filename] of [
  ["/dashboard/schedule", "Vardiya planı", "schedule.png"],
  ["/dashboard/qr", "QR ekranları", "qr-entry-points.png"],
  ["/dashboard/reports", "Devam raporları", "reports.png"],
]) {
  await desktop.goto(`${baseUrl}${path}`);
  await desktop.getByRole("heading", { name: heading }).waitFor();
  await settle(desktop);
  await desktop.screenshot({
    path: `docs/screenshots/${filename}`,
    fullPage: true,
  });
}

await login(mobile);
await settle(mobile);
await mobile.screenshot({
  path: "docs/screenshots/dashboard-mobile.png",
  fullPage: true,
});

await browser.close();
