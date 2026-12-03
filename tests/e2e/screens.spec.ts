// Clicks through all six screens with the real demo data and saves screenshots to docs/screenshots.
import path from "node:path";
import { expect, test, type ConsoleMessage } from "@playwright/test";

const SHOTS = path.join(__dirname, "../../docs/screenshots");
const shot = (name: string) => path.join(SHOTS, name);

// Only these console messages are tolerated: third-party tile/style fetch noise from offline or rate-limited sandboxes.
const TOLERATED = [/favicon/i];

test("six screens with the Central City demo", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m: ConsoleMessage) => {
    if (m.type() === "error" && !TOLERATED.some((r) => r.test(m.text()))) errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));

  // 1. Landing
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Old maps remember what trails forget/ })).toBeVisible();
  // Wait for the hero's entrance animation so the full-page screenshot is not captured mid-fade.
  await expect(page.getByText("Upload a GPX route and see every USGS-recorded mine feature")).toHaveCSS("opacity", "1");
  await page.screenshot({ path: shot("01-landing.png"), fullPage: true });

  // 2. Route Check (demo)
  await page.goto("/check?demo=1");
  await expect(page.getByText("Route A · Fast Money + Hard Money").first()).toBeVisible();
  const aSummary = page.locator("aside").first();
  await expect(aSummary.getByText("1 recorded feature within 50 m: 1 shaft.")).toBeVisible({ timeout: 60_000 });
  await expect(aSummary.getByText("Nearest shaft record: 4 m")).toBeVisible();
  // Feature click shows the honest sentence
  await page
    .getByRole("button", { name: /Mine Shaft/ })
    .first()
    .click();
  await expect(
    page.getByRole("heading", {
      name: "The USGS Central City 1972 map records a Mine Shaft 4 m from this route. Its condition today is unknown.",
    }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /View USGS source record/ })).toHaveAttribute(
    "href",
    /objectid%3D202224/,
  );
  // Open original map: resolve the sheet link (it may appear after the lookup returns)
  await expect(page.getByRole("link", { name: /Open original map/ })).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(1200); // let the map fly-to finish
  await page.screenshot({ path: shot("02-route-check.png") });

  // Safer Alternative: Route A should get the Easy Money-length alternative with zero features.
  await page.getByRole("button", { name: "Find alternatives" }).click();
  await expect(page.getByText(/Alternative 1 · /).first()).toBeVisible({ timeout: 90_000 });
  await expect(page.getByText(/Starts 0 m and finishes 0 m/).first()).toBeVisible();
  await expect(
    page.getByText("0 records within 50 m in the USGS dataset. This does not mean there are no mines.").first(),
  ).toBeVisible();
  await page.screenshot({ path: shot("09-safer-alternative.png") });

  // Zero result is shown as a result on Route B
  await page.getByRole("tab", { name: "Route B" }).click();
  await expect(
    page.getByText("0 records within 50 m in the USGS dataset. This does not mean there are no mines.").first(),
  ).toBeVisible();

  // Satellite toggle with honest label
  await page.getByRole("button", { name: "Satellite", exact: true }).click();
  await expect(page.getByText("Satellite view (context only, not verification)").first()).toBeVisible();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: shot("03-satellite.png") });
  await page.getByRole("button", { name: "Map", exact: true }).click();

  // Share link -> report
  await page.getByRole("button", { name: "Share report link" }).click();
  const link = await page.locator("#permalink").inputValue();
  expect(link).toMatch(/\/report#z=/);

  // 3. Compare
  await page.goto("/compare");
  await expect(page.getByText("Same start and finish.").first()).toBeVisible({ timeout: 60_000 });
  await expect(
    page.getByText("The shorter ride passes 4 m from a Mine Shaft recorded on the USGS Central City 1972 map.").first(),
  ).toBeVisible();
  await expect(page.getByText("1.85 km · 1 recorded shaft")).toBeVisible();
  await expect(page.getByText("4 m from the route · Central City 1972 (1:24000) · condition today unknown")).toBeVisible();
  await expect(page.getByText("2.96 km · 0 recorded features")).toBeVisible();
  await page.screenshot({ path: shot("04-compare.png"), fullPage: true });

  // 4. Area scan (Central City preset)
  await page.goto("/area");
  await expect(page.getByText("distinct official trail names")).toBeVisible({ timeout: 120_000 });
  await expect(page.getByText("of them have at least one recorded mine feature within 50 m")).toBeVisible();
  await expect(page.getByRole("cell", { name: "Easy Money Trail" })).toBeVisible();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: shot("05-area-scan.png"), fullPage: true });

  // 5. Shareable report via permalink (fresh tab, nothing in session storage)
  const ctx = await page
    .context()
    .browser()!
    .newContext({ viewport: { width: 1440, height: 900 } });
  const fresh = await ctx.newPage();
  fresh.on("pageerror", (e) => errors.push("report pageerror: " + e.message));
  await fresh.goto(link);
  await expect(fresh.getByRole("heading", { name: /Shareable report|Route A/ }).first()).toBeVisible();
  await expect(fresh.getByText("Built by Neeraj Kumar").first()).toBeVisible();
  await expect(
    fresh.locator("ol").getByText("The USGS Central City 1972 map records a Mine Shaft 4 m from this route."),
  ).toBeVisible({ timeout: 60_000 });
  await fresh.waitForTimeout(2000);
  await fresh.screenshot({ path: shot("06-report.png"), fullPage: true });
  await ctx.close();

  // 6. Method & limits
  await page.goto("/method");
  await expect(page.getByRole("heading", { name: /What a match means/ })).toBeVisible();
  await page.screenshot({ path: shot("07-method.png"), fullPage: true });

  // Mobile pass on Route Check
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/check?demo=1");
  await expect(page.getByText("Route A · Fast Money + Hard Money").first()).toBeVisible();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: shot("08-route-check-mobile.png"), fullPage: true });

  expect(errors, "console or page errors").toEqual([]);
});
