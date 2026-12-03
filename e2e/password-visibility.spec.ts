import { expect, test } from "@playwright/test";

for (const route of ["/login", "/register", "/invite"]) {
  test(`password visibility preserves input without submitting on ${route}`, async ({
    page,
  }) => {
    await page.goto(route);
    const password = page.locator('input[name="password"]');
    const confirmation = page.locator(
      'input[name="passwordConfirmation"], input[name="confirmation"]',
    );
    await password.fill("VisibilityOnly!2026");
    await expect(password).toHaveAttribute("type", "password");

    let submissions = 0;
    page.on("request", (request) => {
      if (request.method() === "POST") submissions += 1;
    });

    const show = page
      .getByRole("button", { name: "Şifreyi göster", exact: true })
      .first();
    await show.focus();
    await page.keyboard.press("Enter");
    await expect(password).toHaveAttribute("type", "text");
    await expect(password).toHaveValue("VisibilityOnly!2026");
    await expect(
      page.getByRole("button", { name: "Şifreyi gizle", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    if (await confirmation.count()) {
      await expect(confirmation).toHaveAttribute("type", "password");
    }

    await page
      .getByRole("button", { name: "Şifreyi gizle", exact: true })
      .click();
    await expect(password).toHaveAttribute("type", "password");
    await expect(password).toHaveValue("VisibilityOnly!2026");
    expect(submissions).toBe(0);
    await expect(page).toHaveURL(new RegExp(`${route}$`));
  });
}
