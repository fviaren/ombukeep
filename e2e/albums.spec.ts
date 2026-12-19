import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import type { DemoPage } from "../src/content/demo";
import { demo } from "../src/content/demo";
import { addPage, createAlbum, signIn, signUpAndVerify, assignOwnIpAddress } from "./helpers";

test.beforeEach(async ({ page }) => {
  await assignOwnIpAddress(page);
});

const pageTitlesInOrder = (page: Page) =>
  page.getByRole("main").getByRole("listitem").locator("h3");

test("an owner builds an album with dated pages", async ({ page }) => {
  await signUpAndVerify(page, "Elena");
  await createAlbum(page, "Lucía's first year", "From the hospital to her first birthday.");

  await addPage(page, {
    title: "Coming home",
    date: async (form) => {
      await form.getByLabel("How exact is it?").selectOption("day");
      await form.getByLabel("Day").fill("2026-03-14");
    },
  });
  await addPage(page, {
    title: "First beach day",
    date: async (form) => {
      await form.getByLabel("How exact is it?").selectOption("season");
      await form.getByLabel("Season").selectOption("summer");
      await form.getByLabel("Year").fill("2027");
    },
  });
  await addPage(page, { title: "Grandma's visit" });

  await expect(pageTitlesInOrder(page)).toHaveText([
    "Coming home",
    "First beach day",
    "Grandma's visit",
  ]);
  await expect(page.getByText("14 March 2026")).toBeVisible();
  await expect(page.getByText("Summer 2027")).toBeVisible();

  await page.getByRole("link", { name: "Your albums" }).first().click();
  await expect(page.getByText("3 pages")).toBeVisible();
});

test("a page's box says where to add photos or open it", async ({ page }) => {
  await signUpAndVerify(page, "Irene");
  await createAlbum(page, "Our wedding");
  await addPage(page, { title: "The ceremony" });
  await page.getByRole("link", { name: "Add photos or videos to “The ceremony”" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "The ceremony" })).toBeVisible();
  await expect(page.getByText("No photos or videos on this page yet.")).toBeVisible();
});

test("a page with photos has a link to open it", async ({ page }) => {
  const album = demo.albums[0];
  await signIn(page, demo.email, demo.password);
  await page.getByRole("link", { name: album.title }).click();
  const withPhotos = (album.pages as readonly DemoPage[]).find((each) => each.photos.length > 0)!;
  await page.getByRole("link", { name: `Open page “${withPhotos.title}”` }).click();
  await expect(page.getByRole("heading", { level: 1, name: withPhotos.title })).toBeVisible();
});

test("pages can be reordered with the keyboard", async ({ page }) => {
  await signUpAndVerify(page, "Felix");
  await createAlbum(page, "Trip by train");
  await addPage(page, { title: "Departure" });
  await addPage(page, { title: "The mountains" });

  const moveDown = page.getByRole("button", { name: "Move down “Departure”" });
  await moveDown.focus();
  await page.keyboard.press("Enter");

  await expect(pageTitlesInOrder(page)).toHaveText(["The mountains", "Departure"]);
  await expect(page.getByRole("main").getByRole("status")).toHaveText(
    "Moved “Departure” to position 2 of 2.",
  );
  await expect(moveDown).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(page.getByRole("main").getByRole("status")).toHaveText(
    "“Departure” is already last.",
  );
});

test("an owner edits a page and sees helpful errors", async ({ page }) => {
  await signUpAndVerify(page, "Gael");
  await createAlbum(page, "Our wedding");
  await addPage(page, { title: "The ceremony" });

  await page.getByRole("link", { name: "Edit “The ceremony”" }).click();
  await page.getByLabel("Title").fill("");
  await page.getByLabel("How exact is it?").selectOption("year");
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect(page.getByRole("main").getByRole("alert")).toContainText("Check the highlighted");
  await expect(page.getByLabel("Title")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("Give the page a title.")).toBeVisible();
  await expect(page.getByText(/Enter a year between/)).toBeVisible();

  await page.getByLabel("Title").fill("The vows");
  await page.getByLabel("Year").fill("2026");
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect(page.getByRole("heading", { level: 3, name: "The vows" })).toBeVisible();
  await expect(page.getByRole("main").locator("time")).toHaveText("2026");
});

test("deleting asks first and says what will be lost", async ({ page }) => {
  await signUpAndVerify(page, "Hana");
  await createAlbum(page, "Moving house");
  await addPage(page, { title: "Packing" });
  await addPage(page, { title: "New kitchen" });

  await page.getByRole("link", { name: "Delete “Packing”" }).click();
  await expect(page.getByText("“Packing” will be deleted from “Moving house”.")).toBeVisible();
  await page.getByRole("button", { name: "Delete page" }).click();
  await expect(pageTitlesInOrder(page)).toHaveText(["New kitchen"]);

  // Deleting the album is a rare step, on its Edit screen
  await page.getByRole("link", { name: "Edit album" }).click();
  await page.getByRole("link", { name: "Delete album" }).click();
  await expect(page.getByText("“Moving house” and its 1 page will be deleted.")).toBeVisible();
  await page.getByRole("link", { name: "Keep it" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Moving house" })).toBeVisible();

  await page.getByRole("link", { name: "Edit album" }).click();
  await page.getByRole("link", { name: "Delete album" }).click();
  await page.getByRole("button", { name: "Delete album" }).click();
  await expect(page.getByRole("heading", { name: "Start your first album, Hana" })).toBeVisible();
});

test("another owner's album looks like it doesn't exist", async ({ page }) => {
  await signUpAndVerify(page, "Iris");
  await createAlbum(page, "Private diary");
  const albumUrl = page.url();
  await page.context().clearCookies();

  await signIn(page, demo.email, demo.password);
  await expect(page.getByRole("heading", { name: "Your albums" })).toBeVisible();

  for (const path of ["", "/edit", "/delete", "/pages/new", "/stickers", "/sharing"]) {
    const response = await page.goto(`${albumUrl}${path}`);
    expect(response?.status()).toBe(404);
    await expect(page.getByText("Private diary")).toHaveCount(0);
  }
});

test("the demo shows Fluffy's photos but can't add any", async ({ page }) => {
  await signIn(page, demo.email, demo.password);
  await page.getByRole("link", { name: demo.albums[0].title }).click();
  await page.getByRole("link", { name: demo.albums[0].pages[0]?.title ?? "", exact: true }).click();
  await expect(page.getByText("The demo can't add photos or videos")).toBeVisible();
  await expect(page.getByRole("link", { name: "Create your own account" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Choose photos or videos" })).toHaveCount(0);
  const photos = page.getByRole("list", { name: `Photos on ${demo.albums[0].pages[0]?.title}` });
  await expect(photos.getByRole("listitem")).toHaveCount(
    demo.albums[0].pages[0]?.photos.length ?? 0,
  );
});

test.describe("album screens are accessible", () => {
  const screens = [
    { name: "album", path: "" },
    { name: "edit album", path: "/edit" },
    { name: "delete album", path: "/delete" },
    { name: "new page", path: "/pages/new" },
  ] as const;

  for (const { name, path } of screens) {
    for (const colorScheme of ["light", "dark"] as const) {
      test(`${name} in ${colorScheme} mode`, async ({ page }) => {
        await page.emulateMedia({ colorScheme });
        await signIn(page, demo.email, demo.password);
        await page.getByRole("link", { name: demo.albums[0].title }).click();
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(demo.albums[0].title);
        await page.goto(`${page.url()}${path}`);

        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(results.violations).toEqual([]);
      });
    }
  }
});
