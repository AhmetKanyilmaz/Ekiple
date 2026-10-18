import { expect, test } from "@playwright/test";

test("a new business owner can create an organization account", async ({
  page,
}) => {
  const suffix = Date.now().toString();
  const organizationName = `E2E İşletme ${suffix}`;

  await page.goto("/register");
  await page.getByLabel("Şirket adı").fill(organizationName);
  await page.getByLabel("Adınız ve soyadınız").fill("E2E İşletme Sahibi");
  await page
    .getByLabel("E-posta adresiniz")
    .fill(`e2e-owner-${suffix}@demo.local`);
  await page.getByLabel("Parola", { exact: true }).fill("E2eOwner!2026");
  await page.getByLabel("Parola (tekrar)").fill("E2eOwner!2026");
  await page.getByRole("button", { name: "Şirket hesabı oluştur" }).click();

  await page.waitForURL("**/dashboard", { timeout: 20_000 });
  const desktopSidebar = page.locator("aside");
  await expect(desktopSidebar.getByText(organizationName)).toBeVisible();
  await expect(
    desktopSidebar.getByText("İşletme sahibi", { exact: true }),
  ).toBeVisible();

  const secondOrganization = await page.request.post(
    "/api/v1/organizations/bootstrap",
    { data: { organizationName: "İkinci İşletme" } },
  );
  expect(secondOrganization.status()).toBe(409);
});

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
  await expect(
    page.getByRole("region", { name: "Bugünün operasyonu" }),
  ).toBeVisible();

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
  await expect(
    page.getByRole("region", { name: "Çalışan listesi" }),
  ).toBeVisible();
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
  await expect(
    page.getByRole("region", { name: "Vardiya takvimi" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "QR ekranları" }).click();
  await expect(
    page.getByRole("heading", { name: "QR ekranları" }),
  ).toBeVisible();
  await expect(page.getByText("Personel Girişi")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "QR giriş noktaları" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "İzin yönetimi" }).click();
  await expect(
    page.getByRole("region", { name: "İzin talepleri" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Raporlar" }).click();
  await expect(
    page.getByRole("heading", { name: "Devam raporları" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Puantaj özeti" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "CSV indir", exact: true }),
  ).toBeVisible();
});

test("owner can create a branch without leaving the form in a broken state", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("E-posta adresi").fill("owner@demo.local");
  await page.getByLabel("Parola").fill("CalisanDemo!2026");
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await page.waitForURL("**/dashboard", { timeout: 20_000 });

  const branchName = `E2E Şube ${Date.now()}`;
  await page.getByRole("link", { name: "Şubeler" }).click();
  await page.getByRole("button", { name: "Yeni şube" }).click();
  await page.getByLabel("Şube adı").fill(branchName);
  await page.getByRole("button", { name: "Şubeyi kaydet" }).click();

  await expect(page.getByRole("status")).toHaveText(
    "Şube başarıyla oluşturuldu.",
  );
  await expect(page.getByText(branchName, { exact: true })).toBeVisible();
});

test("employee web session stays scoped to employee navigation", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("E-posta adresi").fill("employee@demo.local");
  await page.getByLabel("Parola").fill("CalisanDemo!2026");
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await page.waitForURL("**/dashboard", { timeout: 20_000 });

  await expect(
    page.getByRole("region", { name: "Çalışan hesabı" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Şubeler" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Bildirimler" })).toBeVisible();
});

test("owner can reach responsive document management", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("E-posta adresi").fill("owner@demo.local");
  await page.getByLabel("Parola").fill("CalisanDemo!2026");
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await page.waitForURL("**/dashboard", { timeout: 20_000 });

  await page.getByRole("link", { name: "Belgeler", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Çalışan belgeleri" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Belge listesi" }),
  ).toBeVisible();

  await page.setViewportSize({ width: 320, height: 740 });
  await expect(
    page.getByRole("region", { name: "Belge listesi" }),
  ).toBeVisible();
});

test("owner can preview and commit an employee CSV import", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("E-posta adresi").fill("owner@demo.local");
  await page.getByLabel("Parola").fill("CalisanDemo!2026");
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await page.waitForURL("**/dashboard", { timeout: 20_000 });
  await page.getByRole("link", { name: "Çalışanlar" }).click();

  await page.getByRole("button", { name: "CSV ile içe aktar" }).click();
  const dialog = page.getByRole("dialog", { name: "Çalışanları içe aktar" });
  await expect(dialog).toBeVisible();

  const downloadPromise = page.waitForEvent("download");
  await dialog.getByRole("link", { name: "Şablonu indir" }).click();
  await expect((await downloadPromise).suggestedFilename()).toBe(
    "ekiple-calisan-sablonu.csv",
  );

  const invalidCsv = [
    "employee_number,full_name,email,job_title,branch_name,assignment_type,assignment_start_date",
    "CSV-BAD,E2E Hatalı,,,Olmayan Şube,PRIMARY,2026-01-01",
  ].join("\n");
  await dialog.getByLabel("CSV dosyası").setInputFiles({
    name: "hatali.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(invalidCsv, "utf8"),
  });
  await dialog.getByRole("button", { name: "Dosyayı kontrol et" }).click();
  await expect(dialog.getByText("Şube bulunamadı.")).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "İçe aktarmayı onayla" }),
  ).toBeDisabled();

  const suffix = Date.now().toString();
  const employeeName = `E2E CSV ${suffix}`;
  const validCsv = [
    "employee_number,full_name,email,job_title,branch_name,assignment_type,assignment_start_date",
    `CSV-${suffix},${employeeName},,,Merkez Şube,PRIMARY,2026-01-01`,
  ].join("\n");
  const validBuffer = Buffer.from(validCsv, "utf8");
  await dialog.getByLabel("CSV dosyası").setInputFiles({
    name: "calisanlar.csv",
    mimeType: "text/csv",
    buffer: validBuffer,
  });
  const previewResponsePromise = page.waitForResponse(
    (response) =>
      response.url().includes("/employees/import/preview") &&
      response.request().method() === "POST",
  );
  await dialog.getByRole("button", { name: "Dosyayı kontrol et" }).click();
  const previewBody = (await previewResponsePromise).json() as Promise<{
    data: { contentHash: string };
  }>;
  await expect(dialog.getByText("1 satır aktarılmaya hazır")).toBeVisible();
  await dialog.getByRole("button", { name: "İçe aktarmayı onayla" }).click();
  await expect(dialog.getByText("1 çalışan içe aktarıldı")).toBeVisible();
  await dialog.getByRole("button", { name: "Tamamla" }).click();
  await expect(page.getByText(employeeName, { exact: true })).toBeVisible();

  const retryResponse = await page.request.post(
    "/api/v1/employees/import/commit",
    {
      multipart: {
        file: {
          name: "calisanlar.csv",
          mimeType: "text/csv",
          buffer: validBuffer,
        },
        contentHash: (await previewBody).data.contentHash,
      },
    },
  );
  expect(retryResponse.status()).toBe(201);
  await expect(retryResponse.json()).resolves.toMatchObject({
    data: { idempotent: true, importedEmployees: 1 },
  });
});

test("manager CSV preview marks an unauthorized branch without writing", async ({
  page,
}) => {
  const unauthorizedBranch = `CSV Yetkisiz ${Date.now()}`;
  await page.goto("/login");
  await page.getByLabel("E-posta adresi").fill("owner@demo.local");
  await page.getByLabel("Parola").fill("CalisanDemo!2026");
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await page.waitForURL("**/dashboard", { timeout: 20_000 });
  const branchResponse = await page.request.post("/api/v1/branches", {
    data: { name: unauthorizedBranch },
  });
  expect(branchResponse.status()).toBe(201);
  await page.getByRole("button", { name: "Çıkış yap" }).click();
  await page.waitForURL("**/login", { timeout: 20_000 });
  await page.getByLabel("E-posta adresi").fill("manager@demo.local");
  await page.getByLabel("Parola").fill("CalisanDemo!2026");
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await page.waitForURL("**/dashboard", { timeout: 20_000 });

  const csv = [
    "employee_number,full_name,email,job_title,branch_name,assignment_type,assignment_start_date",
    `MGR-CSV-${Date.now()},Yetkisiz Şube Testi,,,${unauthorizedBranch},PRIMARY,2026-01-01`,
  ].join("\n");
  const response = await page.request.post("/api/v1/employees/import/preview", {
    multipart: {
      file: {
        name: "yonetici.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(csv, "utf8"),
      },
    },
  });

  expect(response.ok()).toBe(true);
  await expect(response.json()).resolves.toMatchObject({
    data: {
      canCommit: false,
      issues: [
        expect.objectContaining({
          rowNumber: 2,
          code: "BRANCH_FORBIDDEN",
        }),
      ],
    },
  });
});

test("Giriş beklenenler kuyruğu sahip ve yetkili şube yöneticisine görünür", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("E-posta adresi").fill("owner@demo.local");
  await page.getByLabel("Parola").fill("CalisanDemo!2026");
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await page.waitForURL("**/dashboard", { timeout: 20_000 });
  await expect(
    page.getByRole("region", { name: "Giriş beklenenler" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Çıkış yap" }).click();
  await page.waitForURL("**/login", { timeout: 20_000 });
  await page.getByLabel("E-posta adresi").fill("manager@demo.local");
  await page.getByLabel("Parola").fill("CalisanDemo!2026");
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await page.waitForURL("**/dashboard", { timeout: 20_000 });
  const queue = page.getByRole("region", { name: "Giriş beklenenler" });
  await expect(queue).toBeVisible();
});

test("manager puantajı kapatabilir, yalnızca owner gerekçeyle açabilir", async ({
  page,
}) => {
  const branchId = "40000000-0000-4000-8000-000000000001";
  const periodMonth = "2025-01-01";
  await page.goto("/login");
  await page.getByLabel("E-posta adresi").fill("owner@demo.local");
  await page.getByLabel("Parola").fill("CalisanDemo!2026");
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await page.waitForURL("**/dashboard", { timeout: 20_000 });

  const periodsResponse = await page.request.get(
    `/api/v1/timesheet-periods?branchId=${branchId}`,
  );
  const periodsBody = (await periodsResponse.json()) as {
    data: Array<{ id: string; periodMonth: string; status: string }>;
  };
  const existing = periodsBody.data.find(
    (period) => period.periodMonth === periodMonth,
  );
  if (existing?.status === "CLOSED") {
    const reopen = await page.request.post(
      `/api/v1/timesheet-periods/${existing.id}/reopen`,
      { data: { reason: "E2E başlangıç durumunu yenile" } },
    );
    expect(reopen.ok()).toBe(true);
  }

  await page.getByRole("button", { name: "Çıkış yap" }).click();
  await page.waitForURL("**/login", { timeout: 20_000 });
  await page.getByLabel("E-posta adresi").fill("manager@demo.local");
  await page.getByLabel("Parola").fill("CalisanDemo!2026");
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await page.waitForURL("**/dashboard", { timeout: 20_000 });
  await page.goto(
    `/dashboard/reports?from=${periodMonth}&to=2025-01-31&branchId=${branchId}`,
  );
  const periodRegion = page.getByRole("region", { name: "Puantaj dönemi" });
  await expect(
    periodRegion.getByText("Dönem açık", { exact: true }),
  ).toBeVisible();
  await periodRegion.getByRole("button", { name: "Kapatmayı hazırla" }).click();
  await periodRegion.getByRole("button", { name: "Dönemi kapat" }).click();
  await expect(
    periodRegion.getByText("Dönem kapalı", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/Sabit snapshot/)).toBeVisible();
  await expect(
    periodRegion.getByText("Dönem kapalı", { exact: true }),
  ).toBeVisible();
  await expect(
    periodRegion.getByRole("button", { name: "Dönemi yeniden aç" }),
  ).toHaveCount(0);
  await expect(
    periodRegion.getByText("yalnızca işletme sahibi yeniden açabilir"),
  ).toBeVisible();

  await page.getByRole("button", { name: "Çıkış yap" }).click();
  await page.waitForURL("**/login", { timeout: 20_000 });
  await page.getByLabel("E-posta adresi").fill("owner@demo.local");
  await page.getByLabel("Parola").fill("CalisanDemo!2026");
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await page.waitForURL("**/dashboard", { timeout: 20_000 });
  await page.goto(
    `/dashboard/reports?from=${periodMonth}&to=2025-01-31&branchId=${branchId}`,
  );
  await periodRegion.getByRole("button", { name: "Dönemi yeniden aç" }).click();
  const reason = periodRegion.getByLabel("Yeniden açma gerekçesi");
  await reason.fill("kısa");
  await expect(
    periodRegion.getByRole("button", { name: "Yeniden aç", exact: true }),
  ).toBeDisabled();
  await reason.fill("E2E bordro düzeltmesi gerekiyor");
  await periodRegion
    .getByRole("button", { name: "Yeniden aç", exact: true })
    .click();
  await expect(
    periodRegion.getByText("Dönem açık", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Canlı veriler", { exact: false })).toBeVisible();
});
