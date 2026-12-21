import type { Browser, BrowserContext, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { demo } from "../src/content/demo";
import {
  addPage,
  assignOwnIpAddress,
  createAlbum,
  expectNoAccessibilityViolations,
  readLatestEmail,
  signIn,
  signUpAndVerify,
} from "./helpers";

// Each person gets their own browser, as they would in real life. They're
// closed after each test, so WebKit doesn't slow down under their weight.
const openContexts: BrowserContext[] = [];

test.afterEach(async () => {
  await Promise.all(openContexts.splice(0).map((context) => context.close()));
});

const newPerson = async (browser: Browser, name: string) => {
  const context = await browser.newContext();
  openContexts.push(context);
  const page = await context.newPage();
  await assignOwnIpAddress(page);
  const account = await signUpAndVerify(page, name);
  return { page, ...account };
};

const openMembers = async (page: Page) => {
  await page.getByRole("link", { name: "Members" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Members" })).toBeVisible();
};

const invite = async (page: Page, email: string, role: "Editor" | "Owner" = "Editor") => {
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("radio", { name: new RegExp(`^${role}`) }).check();
  await page.getByRole("button", { name: "Send invitation" }).click();
  await expect(page.getByRole("status").filter({ hasText: `Invited ${email}` })).toBeVisible();
  const link = await page.getByLabel("Invitation link").inputValue();
  // The emailed link and the one to copy are the same
  expect((await readLatestEmail(email, /invited you to an album/)).link).toBe(link);
  return link;
};

const notFoundHeading = (page: Page) =>
  page.getByRole("heading", { name: "We can't find this page" });

test("an owner invites an editor, who can change pages but not sharing", async ({ browser }) => {
  test.slow();
  const owner = await newPerson(browser, "Ines");
  const editor = await newPerson(browser, "Tomas");

  await createAlbum(owner.page, "Our allotment");
  await addPage(owner.page, { title: "First tomatoes" });
  const albumUrl = owner.page.url();
  await openMembers(owner.page);
  const link = await invite(owner.page, editor.email);
  await expect(owner.page.getByText("Waiting to join")).toBeVisible();

  // Opening the link alone doesn't join: that takes the click
  await editor.page.goto(link);
  await expect(editor.page.getByRole("heading", { name: "Join “Our allotment”" })).toBeVisible();
  await editor.page.goto("/albums");
  await expect(editor.page.getByText("Our allotment")).toHaveCount(0);
  await editor.page.goto(link);
  await editor.page.getByRole("button", { name: "Join album" }).click();
  await expect(editor.page.getByRole("heading", { level: 1, name: "Our allotment" })).toBeVisible();

  // Editors change pages and print stickers…
  await addPage(editor.page, { title: "Bean poles" });
  await expect(editor.page.getByRole("link", { name: "Print QR stickers" })).toBeVisible();
  await expect(
    editor.page.getByText(/^Visitors can't open this album yet: one of its owners/),
  ).toBeVisible();
  // Owners' instructions aren't shown to someone who can't follow them
  await expect(editor.page.getByText(/Set a password to let/)).toHaveCount(0);
  // …but nothing that only owners may do is offered, or reachable
  await expect(editor.page.getByRole("link", { name: "Set a password" })).toHaveCount(0);
  await editor.page.goto(`${albumUrl}/edit`);
  await expect(editor.page.getByRole("heading", { level: 1, name: "Edit album" })).toBeVisible();
  await expect(editor.page.getByRole("link", { name: "Delete album" })).toHaveCount(0);
  await editor.page.goto(albumUrl);
  await editor.page.getByRole("link", { name: "Print QR stickers" }).click();
  await expect(
    editor.page.getByText(
      "Nobody else can open these codes until one of the album's owners sets a password.",
    ),
  ).toBeVisible();
  await expect(editor.page.getByRole("link", { name: "Set a password" })).toHaveCount(0);
  for (const screen of ["sharing", "delete"]) {
    await editor.page.goto(`${albumUrl}/${screen}`);
    await expect(notFoundHeading(editor.page)).toBeVisible();
  }
  await editor.page.goto(albumUrl);
  await openMembers(editor.page);
  await expect(editor.page.getByLabel("Email address")).toHaveCount(0);
  await expect(editor.page.getByRole("button", { name: /^Remove/ })).toHaveCount(0);

  await editor.page.goto("/albums");
  await expect(
    editor.page.getByRole("listitem").filter({ hasText: "Our allotment" }),
  ).toContainText("Editor");

  // The owner sees the new member, and their page
  await owner.page.reload();
  await expect(owner.page.getByText(editor.email)).toBeVisible();
  await expect(owner.page.getByText("Waiting to join")).toHaveCount(0);
  await owner.page.goto(albumUrl);
  await expect(owner.page.getByRole("heading", { level: 3, name: "Bean poles" })).toBeVisible();
});

test("an invitation works once, and only for the invited address", async ({ browser }) => {
  test.slow();
  const owner = await newPerson(browser, "Mara");
  const invited = await newPerson(browser, "Jun");
  const stranger = await newPerson(browser, "Pia");

  await createAlbum(owner.page, "Grandpa's stories");
  await openMembers(owner.page);
  const link = await invite(owner.page, invited.email);

  await stranger.page.goto(link);
  await expect(
    stranger.page.getByRole("heading", { name: "This invitation is for another email address" }),
  ).toBeVisible();
  await expect(stranger.page.getByText("Grandpa's stories")).toHaveCount(0);
  await expect(stranger.page.getByRole("button", { name: "Join album" })).toHaveCount(0);

  await invited.page.goto(link);
  await invited.page.getByRole("button", { name: "Join album" }).click();
  await expect(
    invited.page.getByRole("heading", { level: 1, name: "Grandpa's stories" }),
  ).toBeVisible();
  // A used link leads its member back in, and nobody else anywhere
  await invited.page.goto(link);
  await expect(
    invited.page.getByRole("heading", { level: 1, name: "Grandpa's stories" }),
  ).toBeVisible();

  // A cancelled invitation can't be used
  const cancelled = await invite(owner.page, stranger.email);
  await owner.page.getByRole("button", { name: `Cancel invitation for ${stranger.email}` }).click();
  await expect(owner.page.getByText("Invitation cancelled.")).toBeVisible();
  await stranger.page.goto(cancelled);
  await expect(
    stranger.page.getByRole("heading", { name: "This invitation can't be used" }),
  ).toBeVisible();
});

test("someone without an account comes back to the invitation after signing up", async ({
  browser,
  page,
}) => {
  test.slow();
  await assignOwnIpAddress(page);
  const owner = await newPerson(browser, "Noor");
  await createAlbum(owner.page, "Wedding plans");
  await openMembers(owner.page);
  const email = `guest-${Date.now()}@example.com`;
  const link = await invite(owner.page, email);

  await page.goto(link);
  await expect(page.getByRole("heading", { name: "You're invited to an album" })).toBeVisible();
  // Nothing about the album shows before signing in
  await expect(page.getByText("Wedding plans")).toHaveCount(0);
  await page.getByRole("link", { name: "Create an account" }).click();
  await page.getByLabel("Your name").fill("Ravi");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(`scrapbook-${crypto.randomUUID()}`);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
  await page.goto((await readLatestEmail(email, /confirm your email/i)).link);

  await expect(page.getByRole("heading", { name: "Join “Wedding plans”" })).toBeVisible();
});

test("an album always keeps an owner", async ({ browser }) => {
  test.slow();
  const first = await newPerson(browser, "Lena");
  const second = await newPerson(browser, "Omar");

  await createAlbum(first.page, "Our flat");
  await openMembers(first.page);
  await expect(first.page.getByText(/You're the album's only owner/)).toBeVisible();
  await expect(first.page.getByRole("button", { name: "Leave album" })).toHaveCount(0);

  const link = await invite(first.page, second.email);
  await second.page.goto(link);
  await second.page.getByRole("button", { name: "Join album" }).click();

  // With a second owner, the first can leave
  await first.page.reload();
  await first.page.getByRole("button", { name: "Make owner instead: Omar" }).click();
  await expect(first.page.getByText("Role changed.")).toBeVisible();
  await first.page.getByRole("button", { name: "Leave album" }).click();
  await expect(first.page.getByRole("heading", { name: "Your albums" })).toBeVisible();
  await expect(first.page.getByText("Our flat")).toHaveCount(0);

  // Now the second is the only owner, and can't leave
  await second.page.goto("/albums");
  await second.page.getByRole("link", { name: "Our flat" }).click();
  await openMembers(second.page);
  await expect(second.page.getByText(/You're the album's only owner/)).toBeVisible();
  await expect(second.page.getByRole("button", { name: "Leave album" })).toHaveCount(0);
});

test("the demo can't send invitations", async ({ page }) => {
  await assignOwnIpAddress(page);
  await signIn(page, demo.email, demo.password);
  await page.getByRole("link", { name: demo.albums[0].title }).click();
  await openMembers(page);
  await expect(page.getByText("The demo can't send invitations.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Send invitation" })).toHaveCount(0);
});

test.describe("members and invitation screens are accessible", () => {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`in ${colorScheme} mode`, async ({ browser }) => {
      test.slow();
      const owner = await newPerson(browser, "Ada");
      const guest = await newPerson(browser, "Bea");
      await owner.page.emulateMedia({ colorScheme });
      await guest.page.emulateMedia({ colorScheme });

      await createAlbum(owner.page, "Garden");
      await openMembers(owner.page);
      const link = await invite(owner.page, guest.email);
      await expectNoAccessibilityViolations(owner.page);

      await guest.page.goto(link);
      await expect(guest.page.getByRole("button", { name: "Join album" })).toBeVisible();
      await expectNoAccessibilityViolations(guest.page);
    });
  }
});
