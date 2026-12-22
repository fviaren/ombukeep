import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { demo } from "../src/content/demo";
import {
  readLatestEmail,
  signIn,
  signUpAndVerify,
  strongPassword,
  assignOwnIpAddress,
} from "./helpers";

test.beforeEach(async ({ page }) => {
  await assignOwnIpAddress(page);
});

test("a new owner signs up, confirms their email and signs out", async ({ page }) => {
  await signUpAndVerify(page, "Ana");

  await expect(page.getByRole("heading", { name: "Start your first album, Ana" })).toBeVisible();

  await page.getByRole("link", { name: "Account" }).click();
  await expect(page.getByText("(this device)")).toBeVisible();
  // Sign out is always in the header
  await page.getByRole("banner").getByRole("button", { name: "Sign out" }).click();

  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
});

test("a password that appeared in a data breach is refused", async ({ page }) => {
  await page.goto("/sign-up");
  await page.getByLabel("Your name").fill("Breach");
  await page.getByLabel("Email").fill(`breach-${Date.now()}@example.com`);
  await page.getByLabel("Password").fill("password1234");
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page.getByRole("main").getByRole("alert")).toContainText("data breach");
});

test("an unverified owner can't sign in yet", async ({ page }) => {
  const email = `unverified-${Date.now()}@example.com`;
  const password = strongPassword();
  await page.goto("/sign-up");
  await page.getByLabel("Your name").fill("Unverified");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();

  await signIn(page, email, password);

  await expect(page.getByRole("main").getByRole("alert")).toContainText("Confirm your email first");
});

test.describe("signed-out visitors", () => {
  for (const path of ["/albums", "/account"]) {
    test(`are sent to sign in from ${path}`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/sign-in$/);
    });
  }
});

test("owners only see their own albums", async ({ page }) => {
  await signIn(page, demo.email, demo.password);
  const [firstAlbum] = demo.albums;
  await expect(page.getByRole("heading", { name: firstAlbum.title })).toBeVisible();
  await page.context().clearCookies();

  await signUpAndVerify(page, "Ben");

  await expect(page.getByRole("heading", { name: firstAlbum.title })).toHaveCount(0);
});

test("repeated wrong passwords are slowed down", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(demo.email);
  await page.getByLabel("Password").fill("not-the-right-password");
  const signInButton = page.getByRole("button", { name: "Sign in" });

  for (let attempt = 0; attempt < 6; attempt += 1) {
    await signInButton.click();
    await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  }

  await expect(page.getByRole("main").getByRole("alert")).toContainText("Too many attempts");
});

test("an owner resets a forgotten password", async ({ page }) => {
  const { email, password } = await signUpAndVerify(page, "Cleo");
  await page.context().clearCookies();

  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("main").getByText("we've sent it a link")).toBeVisible();

  const reset = await readLatestEmail(email, /reset your/i);
  await page.goto(reset.link);

  // The current password is refused
  await page.getByLabel("New password").fill(password);
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "That's your current password",
  );

  const newPassword = strongPassword();
  await page.getByLabel("New password").fill(newPassword);
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByRole("main").getByText("Password changed")).toBeVisible();

  await signIn(page, email, newPassword);
  await expect(page.getByRole("heading", { name: "Your albums" })).toBeVisible();
});

test.describe("signed-in pages are accessible", () => {
  for (const path of ["/albums", "/account"]) {
    for (const colorScheme of ["light", "dark"] as const) {
      test(`${path} in ${colorScheme} mode`, async ({ page }) => {
        await page.emulateMedia({ colorScheme });
        await signIn(page, demo.email, demo.password);
        await expect(page.getByRole("heading", { name: "Your albums" })).toBeVisible();
        // Signing in refreshes the page in the background; let that finish first
        await page.waitForLoadState("networkidle");
        await page.goto(path);
        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(results.violations).toEqual([]);
      });
    }
  }
});

test("signing up with a registered email emails its owner and reveals nothing", async ({
  page,
}) => {
  const { email } = await signUpAndVerify(page, "Dana");
  await page.context().clearCookies();

  await page.goto("/sign-up");
  await page.getByLabel("Your name").fill("Someone else");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(strongPassword());
  await page.getByRole("button", { name: "Create account" }).click();

  // Exactly the same page as a new sign-up
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
  const notice = await readLatestEmail(email, /already have an account on Ombukeep/);
  expect(notice.link).toMatch(/\/sign-in$/);
});

test("the password can be shown and is hidden again when the form is sent", async ({ page }) => {
  await page.goto("/sign-in");
  const password = page.getByLabel("Password");
  await password.fill("not-a-real-password");

  await page.getByRole("button", { name: "Show password" }).click();
  await expect(password).toHaveAttribute("type", "text");
  await expect(page.getByRole("button", { name: "Hide password" })).toBeVisible();

  await page.getByLabel("Email").fill(demo.email);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(password).toHaveAttribute("type", "password");
});

test.describe("the demo account", () => {
  // Its login is public, so one visitor must not be able to change it for the
  // next. Each request is what a visitor could send by hand, bypassing the UI.
  const changes = [
    {
      path: "change-password",
      data: { currentPassword: demo.password, newPassword: strongPassword() },
    },
    { path: "update-user", data: { name: "Someone else" } },
    { path: "revoke-other-sessions", data: {} },
    { path: "revoke-sessions", data: {} },
  ];

  for (const { path, data } of changes) {
    test(`refuses ${path}`, async ({ page, baseURL }) => {
      await signIn(page, demo.email, demo.password);
      await expect(page).toHaveURL(/\/albums$/);

      const response = await page.request.post(`/api/auth/${path}`, {
        data,
        headers: { origin: baseURL ?? "" },
      });
      expect(response.status()).toBe(403);
    });
  }

  test("sends no emails to its address", async ({ page, baseURL }) => {
    const response = await page.request.post("/api/auth/request-password-reset", {
      data: { email: demo.email, redirectTo: "/reset-password" },
      // Its own address, so other tests' resets don't hit the rate limit first
      headers: {
        origin: baseURL ?? "",
        "x-forwarded-for": `10.0.0.${test.info().workerIndex + 1}`,
      },
    });
    expect(response.status()).toBe(403);
  });

  test("sees only its own device", async ({ page, browser }) => {
    const otherVisitor = await browser.newContext();
    const otherPage = await otherVisitor.newPage();
    await assignOwnIpAddress(otherPage);
    await signIn(otherPage, demo.email, demo.password);
    await expect(otherPage).toHaveURL(/\/albums$/);
    await signIn(page, demo.email, demo.password);
    await expect(page).toHaveURL(/\/albums$/);

    await page.goto("/account");
    const sessions = page.getByRole("region", { name: "Where you're signed in" });
    await expect(sessions.getByRole("listitem")).toHaveCount(1);
    await expect(sessions.getByText("(this device)")).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign out on all other devices" })).toHaveCount(
      0,
    );
    await otherVisitor.close();
  });
});

test("on phones, Sign in is beside the name", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/");
  const header = page.getByRole("banner");
  const name = await header.getByRole("link", { name: "Ombukeep" }).boundingBox();
  const signIn = await header.getByRole("link", { name: "Sign in" }).boundingBox();
  if (!name || !signIn) throw new Error("The header has no links");
  expect(signIn.x).toBeGreaterThan(name.x + name.width);
  expect(signIn.y).toBeLessThan(name.y + name.height);
});
