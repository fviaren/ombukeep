import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const pages = [
  { name: "home", path: "/", status: 200 },
  { name: "page not found", path: "/this-page-does-not-exist", status: 404 },
  { name: "sign in", path: "/sign-in", status: 200 },
  { name: "sign up", path: "/sign-up", status: 200 },
  { name: "check your inbox", path: "/check-email", status: 200 },
  { name: "forgot password", path: "/forgot-password", status: 200 },
  { name: "reset password", path: "/reset-password", status: 200 },
] as const;

const colorSchemes = ["light", "dark"] as const;

for (const { name, path, status } of pages) {
  test.describe(`${name} page`, () => {
    test(`responds with ${status}`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(status);
    });

    test("has a language and exactly one main heading", async ({ page }) => {
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    });

    for (const colorScheme of colorSchemes) {
      test(`has no accessibility violations in ${colorScheme} mode`, async ({ page }) => {
        await page.emulateMedia({ colorScheme });
        await page.goto(path);
        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(results.violations).toEqual([]);
      });
    }

    test("lets keyboard users skip to the content", async ({ page, browserName }) => {
      await page.goto(path);
      const skipLink = page.getByRole("link", { name: "Skip to content" });
      if (browserName === "webkit") {
        // Playwright's WebKit doesn't move to links with Tab (like Safari's
        // default setting), so only the link's behaviour is tested here
        await skipLink.focus();
      } else {
        await page.keyboard.press("Tab");
        await expect(skipLink).toBeFocused();
      }
      await page.keyboard.press("Enter");
      await expect(page.locator("main")).toBeFocused();
    });
  });
}
