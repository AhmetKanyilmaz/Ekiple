import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const baseUrl = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000";
await mkdir("docs/screenshots", { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
});
await page.goto(`${baseUrl}/login`);
await page.getByLabel("E-posta adresi").fill("owner@demo.local");
await page.getByLabel("Parola").fill("CalisanDemo!2026");
await page.getByRole("button", { name: "Giriş yap" }).click();
await page.waitForURL("**/dashboard", { timeout: 20_000 });
await page.getByRole("heading", { name: "Genel bakış" }).waitFor();
await page.screenshot({
  path: "docs/screenshots/dashboard.png",
  fullPage: true,
});

for (const [path, heading, filename] of [
  ["/dashboard/schedule", "Vardiya planı", "schedule.png"],
  ["/dashboard/qr", "QR ekranları", "qr-entry-points.png"],
  ["/dashboard/reports", "Devam raporları", "reports.png"],
]) {
  await page.goto(`${baseUrl}${path}`);
  await page.getByRole("heading", { name: heading }).waitFor();
  await page.screenshot({
    path: `docs/screenshots/${filename}`,
    fullPage: true,
  });
}

await browser.close();
