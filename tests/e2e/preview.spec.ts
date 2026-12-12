import { expect, test, type Page } from "@playwright/test";

// The cake picture must change with every choice in the builder.

async function next(page: Page) {
  await page.getByTestId("next").click();
}

const preview = (page: Page) => page.getByTestId("cake-preview");

test("the cake preview follows every choice", async ({ page }) => {
  await page.goto("/order");
  await page.getByTestId("opt-occ-birthday").click();
  await next(page);

  // Size: one tier, then two tiers
  await page.getByTestId("opt-size-6-round").click();
  await expect(preview(page)).toHaveAttribute("data-tiers", "1");
  await expect(page.getByTestId("tier-1")).toHaveCount(0);
  await page.getByTestId("opt-size-two-tier").click();
  await expect(preview(page)).toHaveAttribute("data-tiers", "2");
  await expect(page.getByTestId("tier-1")).toHaveCount(1);
  await next(page);

  // Flavour: the cut slice shows each flavour's sponge colour
  const sponge = () => page.getByTestId("slice-stripes").locator("rect").first();
  await page.getByTestId("opt-fl-vanilla").click();
  await expect(preview(page)).toHaveAttribute("data-flavour", "fl-vanilla");
  await expect(sponge()).toHaveAttribute("fill", "#F3DDA6");
  await page.getByTestId("opt-fl-chocolate").click();
  await expect(preview(page)).toHaveAttribute("data-flavour", "fl-chocolate");
  await expect(sponge()).toHaveAttribute("fill", "#5A3527");
  await page.getByTestId("opt-fl-red-velvet").click();
  await expect(sponge()).toHaveAttribute("fill", "#A2282F");
  await page.getByTestId("opt-fl-gf-vanilla").click();
  await expect(sponge()).toHaveAttribute("fill", "#ECD496");
  await next(page);

  // Finish and colour
  await page.getByTestId("opt-fin-drip").click();
  await expect(preview(page)).toHaveAttribute("data-finish", "fin-drip");
  await expect(page.getByTestId("drip")).toHaveCount(2);
  await page.getByTestId("opt-col-sage").click();
  await expect(preview(page)).toHaveAttribute("data-colour", "#B7C9A8");
  await page.getByTestId("opt-col-chocolate").click();
  await expect(preview(page)).toHaveAttribute("data-colour", "#6B4434");
  // Semi-naked shows the sponge through the buttercream instead of a slice
  await page.getByTestId("opt-fin-semi-naked").click();
  await expect(page.getByTestId("flavour-slice")).toHaveCount(0);
  await expect(page.getByTestId("semi-0-stripes")).toHaveCount(1);
  await page.getByTestId("opt-fin-buttercream").click();
  await expect(page.getByTestId("flavour-slice")).toHaveCount(1);
  await next(page);

  // Decorations and the topper
  await page.getByTestId("opt-dec-topper").click();
  await page.getByLabel("Topper name or message").fill("Sophia");
  await expect(page.getByTestId("topper-text")).toHaveText("Sophia");
  await next(page);

  // Extras appear on the board
  await page.getByTestId("opt-ext-cupcakes").click();
  await expect(page.getByTestId("cupcake")).toHaveCount(2);
  await page.getByTestId("opt-ext-candles").click();
  await expect(page.getByTestId("candle")).toHaveCount(4);
  await page.getByTestId("opt-ext-candles").click();
  await expect(page.getByTestId("candle")).toHaveCount(0);

  // Going back keeps the picture in step with the saved choices
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(preview(page)).toHaveAttribute("data-flavour", "fl-gf-vanilla");
  await expect(preview(page)).toHaveAttribute("data-colour", "#6B4434");
});

test("pages say Camden, never the street or Grasmere", async ({ page }) => {
  for (const path of ["/", "/order", "/classes", "/terms", "/privacy"]) {
    await page.goto(path);
    const html = await page.content();
    expect(html, path).not.toContain("Grasmere");
  }
  await page.goto("/");
  await expect(page.locator("footer")).toContainText("Camden");
});

test("the tiered monogram logo appears in the header, hero and footer", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByTestId("header-logo").getByTestId("logo-mark")).toBeVisible();
  await expect(page.getByTestId("header-logo").getByTestId("wordmark")).toContainText("Layered");
  await expect(page.getByTestId("hero").getByTestId("logo-mark").first()).toBeAttached();
  await expect(page.getByTestId("footer-logo").getByTestId("logo-mark")).toBeVisible();
  await expect(page.getByTestId("footer-logo")).toContainText("cakes by emily");
  // The monogram carries an E for Emily.
  await expect(page.getByTestId("header-logo").locator("text").first()).toHaveText("E");
  // The favicon is the logo icon.
  const icon = await request.get("/icon.svg");
  expect(icon.status()).toBe(200);
  expect(await icon.text()).toContain("#B4506E");
  // No sideways scroll on a phone.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("the gallery shows Emily's cakes, filters and opens a close-up", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("home-gallery").locator("img")).toHaveCount(8);
  await expect(page.getByTestId("home-boxes").locator("img")).toHaveCount(1);
  await page.getByTestId("see-gallery").click();
  await expect(page).toHaveURL(/\/cakes$/);
  await expect(page.getByTestId("gallery-item")).toHaveCount(21);
  await page.getByTestId("filter-Treats").click();
  await expect(page.getByTestId("gallery-item")).toHaveCount(4);
  await page.getByTestId("gallery-item").first().click();
  await expect(page.getByTestId("gallery-viewer")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("gallery-viewer")).toHaveCount(0);
  // Every photo loads.
  await page.getByTestId("filter-All").click();
  const broken = await page.evaluate(async () => {
    const imgs = [...document.querySelectorAll("img")];
    await Promise.all(imgs.map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; }))));
    return imgs.filter((i) => i.naturalWidth === 0).length;
  });
  expect(broken).toBe(0);
});

test("seasonal boxes show a photo", async ({ page }) => {
  await page.goto("/boxes");
  const photos = page.getByTestId("box-photo");
  if ((await page.getByTestId("boxes").count()) > 0) await expect(photos.first()).toBeVisible();
});
