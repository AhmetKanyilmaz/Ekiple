import { expect, test } from "@playwright/test";

async function loginAsOwner(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("E-posta adresi").fill("owner@demo.local");
  await page.getByLabel("Parola").fill("CalisanDemo!2026");
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await page.waitForURL("**/dashboard");
}

async function loginAsEmployee(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("E-posta adresi").fill("employee@demo.local");
  await page.getByLabel("Parola").fill("CalisanDemo!2026");
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await page.waitForURL("**/dashboard");
}

async function loginAsManager(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("E-posta adresi").fill("manager@demo.local");
  await page.getByLabel("Parola").fill("CalisanDemo!2026");
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await page.waitForURL("**/dashboard");
}

async function pendingReviewCount(page: import("@playwright/test").Page) {
  const text = await page.getByText(/bekleyen inceleme talebi/).textContent();
  const count = Number(text?.match(/^\d+/)?.[0]);
  expect(Number.isFinite(count)).toBe(true);
  return count;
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

test("dashboard theme toggle applies and persists dark mode", async ({
  page,
}) => {
  await loginAsOwner(page);

  const themeToggle = page.getByRole("button", { name: "Koyu moda geç" });
  await themeToggle.click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(
    page.getByRole("button", { name: "Açık moda geç" }),
  ).toBeVisible();

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("dashboard uses the system dark preference when no choice is saved", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await loginAsOwner(page);

  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(
    page.getByRole("button", { name: "Açık moda geç" }),
  ).toBeVisible();
});

test("mobile dashboard header exposes the theme toggle", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await loginAsOwner(page);

  await page.getByRole("button", { name: "Koyu moda geç" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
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
  await expect(
    page.getByRole("link", { name: "İzin taleplerini incele" }),
  ).toBeVisible();
});

test("owner overview presents workforce planning summaries below live operations", async ({
  page,
}) => {
  await loginAsOwner(page);

  await expect(
    page.getByRole("heading", { name: "Bugünün vardiya özeti" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Yaklaşan izinler" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Şube kadro dağılımı" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Yaklaşan vardiyalar" }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Bugünün vardiya özeti" })
      .getByRole("link", { name: "Vardiya planını aç" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "İzin yönetimini aç" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 320, height: 800 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});

test("manager overview excludes a shift from a branch outside their scope", async ({
  baseURL,
  browser,
  page,
}) => {
  await loginAsOwner(page);
  const suffix = Date.now().toString();
  const hiddenBranchName = `E2E kapsam dışı şube ${suffix}`;
  let hiddenBranchId: string | undefined;
  let hiddenShiftId: string | undefined;

  try {
    const branchResponse = await page.request.post("/api/v1/branches", {
      data: { name: hiddenBranchName },
    });
    expect(branchResponse.status()).toBe(201);
    const branchResult = (await branchResponse.json()) as {
      data: { id: string };
    };
    hiddenBranchId = branchResult.data.id;

    const shiftDate = new Date();
    shiftDate.setUTCDate(shiftDate.getUTCDate() + 2);
    const shiftResponse = await page.request.post("/api/v1/shifts", {
      data: {
        employeeId: "50000000-0000-4000-8000-000000000002",
        branchId: hiddenBranchId,
        plannedLocalDate: shiftDate.toISOString().slice(0, 10),
        startTime: "09:00",
        endTime: "17:00",
        expectedBreakMinutes: 30,
        lateToleranceMinutes: 5,
        earlyDepartureToleranceMinutes: 5,
        createSupportAssignment: true,
      },
    });
    expect(shiftResponse.status()).toBe(201);
    const shiftResult = (await shiftResponse.json()) as {
      data: { id: string };
    };
    hiddenShiftId = shiftResult.data.id;

    const managerContext = await browser.newContext({
      baseURL,
    });
    try {
      const managerPage = await managerContext.newPage();
      await loginAsManager(managerPage);
      await expect(
        managerPage.getByRole("heading", { name: "Yaklaşan vardiyalar" }),
      ).toBeVisible();
      await expect(managerPage.getByText("Merkez Şube")).toBeVisible();
      await expect(managerPage.getByText(hiddenBranchName)).toHaveCount(0);
    } finally {
      await managerContext.close();
    }
  } finally {
    if (hiddenShiftId) {
      const cancelResponse = await page.request.delete(
        `/api/v1/shifts/${hiddenShiftId}`,
      );
      expect(cancelResponse.status()).toBe(200);
    }
    if (hiddenBranchId) {
      const deactivateResponse = await page.request.patch(
        `/api/v1/branches/${hiddenBranchId}`,
        { data: { isActive: false } },
      );
      expect(deactivateResponse.status()).toBe(200);
    }
  }
});

test("employee leave request raises the owner review count and notification", async ({
  baseURL,
  browser,
  page,
}) => {
  await loginAsOwner(page);
  const reviewCountBefore = await pendingReviewCount(page);
  const notificationsBeforeResponse = await page.request.get(
    "/api/v1/notifications",
  );
  expect(notificationsBeforeResponse.status()).toBe(200);
  const notificationsBefore = (await notificationsBeforeResponse.json()) as {
    data: { readAt: string | null }[];
  };
  const unreadNotificationCountBefore = notificationsBefore.data.filter(
    (notification) => notification.readAt === null,
  ).length;

  const employeeContext = await browser.newContext({
    baseURL,
  });
  const employeePage = await employeeContext.newPage();
  await loginAsEmployee(employeePage);
  const existingLeavesResponse =
    await employeePage.request.get("/api/v1/leaves");
  expect(existingLeavesResponse.status()).toBe(200);
  const existingLeaves = (await existingLeavesResponse.json()) as {
    data: { startDate: string; endDate: string }[];
  };
  const startDate = Array.from({ length: 335 }, (_, offset) => {
    const date = new Date();
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCDate(date.getUTCDate() + 31 + offset);
    return date.toISOString().slice(0, 10);
  }).find((candidate) =>
    existingLeaves.data.every(
      (leave) => candidate < leave.startDate || candidate > leave.endDate,
    ),
  );
  expect(startDate).toBeTruthy();
  const response = await employeePage.request.post("/api/v1/leaves", {
    data: {
      leaveType: "OTHER",
      startDate: startDate!,
      endDate: startDate!,
      portion: "FULL_DAY",
      reason: "E2E ana ekran ve bildirim doğrulaması",
    },
  });
  expect(response.status()).toBe(201);
  const leaveResponse = (await response.json()) as { data: { id: string } };
  await employeeContext.close();

  try {
    await expect(
      page.getByText(`${reviewCountBefore + 1} bekleyen inceleme talebi`),
    ).toBeVisible({ timeout: 20_000 });
    await expect(
      page.getByRole("link", {
        name: `Bildirimler, ${unreadNotificationCountBefore + 1} okunmamış bildirim`,
      }),
    ).toBeVisible();
    const notificationsResponse = await page.request.get(
      "/api/v1/notifications",
    );
    expect(notificationsResponse.status()).toBe(200);
    const notifications = (await notificationsResponse.json()) as {
      data: {
        notificationType: string;
        payload: { leaveRequestId?: string };
        readAt: string | null;
      }[];
    };
    expect(notifications.data).toContainEqual(
      expect.objectContaining({
        notificationType: "LEAVE_SUBMITTED",
        payload: { leaveRequestId: leaveResponse.data.id },
        readAt: null,
      }),
    );
    expect(
      notifications.data.filter((notification) => notification.readAt === null),
    ).toHaveLength(unreadNotificationCountBefore + 1);
    await page.getByRole("link", { name: /Bildirimler/ }).click();
    await expect(
      page.getByRole("button", { name: /Yeni izin talebi, okunmadı/ }).first(),
    ).toBeVisible();
  } finally {
    const cancellationResponse = await page.request.patch(
      `/api/v1/leaves/${leaveResponse.data.id}`,
      { data: { action: "CANCEL", reason: "E2E test cleanup" } },
    );
    expect(cancellationResponse.status()).toBe(200);
  }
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
  await expect(page).toHaveTitle(/Ekiple/);
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
    "href",
    "/ekiple.png",
  );
  await expect
    .poll(() =>
      page
        .getByRole("img", { name: "Ekiple" })
        .locator("img")
        .evaluate((image) => (image as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  await expect(page.getByRole("img", { name: "Ekiple" })).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);

  await page.goto("/register");
  await expect(
    page.getByRole("heading", { name: "Açık kayıt kapalı" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});
