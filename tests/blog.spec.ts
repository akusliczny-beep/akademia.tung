import { test, expect } from "@playwright/test";
import { ogLocales, useTranslations } from "../src/i18n";
import settings from "../src/site.config.json" with { type: "json" };

const language = "pl";
const t = useTranslations(language);

test("Home categories and URL state after reload", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".post-feed")).toHaveAttribute(
    "data-ready",
    "true",
  );
  for (const category of ["practice", "theory"] as const) {
    await page
      .getByRole("button", { name: t(`category.${category}`), exact: true })
      .click();
    await expect(
      page.locator(`.post-card:not([data-category="${category}"])`),
    ).toHaveCount(0);
  }
  await expect(page).toHaveURL(/category=theory/);
  await page.reload();
  await expect(
    page.locator('.post-card[data-category="theory"]'),
  ).toHaveCount(0);
});

test("Tags, month archives, and an unknown category", async ({ page }) => {
  await page.goto("/posts/?category=missing&page=-5");
  await expect(page.getByText(t("post.emptyTitle"))).toBeVisible();
  await page.getByRole("button", { name: t("post.viewAll") }).click();
  await expect(page.locator(".post-card").first()).toBeVisible();
});

test("Search, empty results, and focus restoration", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".post-feed")).toHaveAttribute(
    "data-ready",
    "true",
  );
  const opener = page.getByRole("button", {
    name: t("nav.search"),
    exact: true,
  });
  await opener.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await page
    .getByRole("searchbox", { name: t("search.keywords") })
    .fill("Tung");
  await expect(dialog.locator(".search-result").first()).toBeVisible();
  await page
    .getByRole("searchbox", { name: t("search.keywords") })
    .fill("no-such-post-9876");
  await expect(dialog.getByText(t("search.emptyTitle"))).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(opener).toBeFocused();
  await page.keyboard.press("Control+k");
  await expect(dialog).toBeVisible();
  await page
    .getByRole("searchbox", { name: t("search.keywords") })
    .fill("Tung");
  await dialog.locator(".search-result").first().click();
  await expect(page).toHaveURL(/\/posts\//);
  await expect(page.locator("#article-body")).toBeVisible();
});

test("Theme persistence across reloads and pages", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".post-feed")).toHaveAttribute(
    "data-ready",
    "true",
  );
  await page.getByRole("button", { name: t("nav.dark") }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.locator("html")).toHaveCSS("filter", "none");
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.goto("/about/");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("button", { name: t("nav.light") }).click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
});

test("Blocked storage: themes still switch without errors", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(Storage.prototype, "getItem", {
      value: () => {
        throw new Error("Storage blocked");
      },
    });
    Object.defineProperty(Storage.prototype, "setItem", {
      value: () => {
        throw new Error("Storage blocked");
      },
    });
  });
  await page.goto("/");
  await expect(page.locator(".post-feed")).toHaveAttribute(
    "data-ready",
    "true",
  );
  await page.getByRole("button", { name: t("nav.dark") }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  expect(errors).toEqual([]);
});

test("Page layouts, assets, and browser errors", async ({ page, isMobile }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  for (const path of [
    "/",
    "/posts/",
    "/projects/",
    "/about/",
    "/posts/wuhu-11-27-reumatoidalne-zapalenie-stawow/",
  ]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await page.evaluate(() => document.fonts.ready);
    const size = await page.evaluate(() => ({
      width: innerWidth,
      content: document.documentElement.scrollWidth,
    }));
    expect(size.content, path).toBeLessThanOrEqual(size.width);
    await page.evaluate(async () => {
      scrollTo(0, document.body.scrollHeight);
      await Promise.all(
        [...document.images]
          .filter((image) => image.getClientRects().length > 0)
          .map((image) => image.decode().catch(() => {})),
      );
      scrollTo(0, 0);
    });
    const broken = await page.locator("img").evaluateAll((images) =>
      images
        .filter((image) => image.getClientRects().length > 0)
        .filter((image) => {
          try {
            return (
              new URL((image as HTMLImageElement).src, location.href).origin ===
              location.origin
            );
          } catch {
            return false;
          }
        })
        .filter(
          (image) =>
            !(image as HTMLImageElement).
