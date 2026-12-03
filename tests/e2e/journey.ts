// Shared judge-journey steps: landing -> compare -> inspect shaft -> report permalink in a fresh context.
import path from "node:path";
import { expect, type Browser, type BrowserContext } from "@playwright/test";

export const SHOTS = path.join(__dirname, "../../docs/screenshots");

/** Stub WebGL so the map must fall back to the SVG surface. */
export const DISABLE_WEBGL = () => {
  const original = HTMLCanvasElement.prototype.getContext as unknown as (...a: unknown[]) => unknown;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: unknown, ...rest: unknown[]) {
    if (type === "webgl" || type === "webgl2" || type === "experimental-webgl") return null;
    return original.call(this, type, ...rest);
  } as unknown as typeof HTMLCanvasElement.prototype.getContext;
};

export async function newJourneyContext(browser: Browser, noWebGL: boolean): Promise<BrowserContext> {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  if (noWebGL) await ctx.addInitScript(DISABLE_WEBGL);
  return ctx;
}

export async function runJourney(browser: Browser, opts: { noWebGL: boolean; shotPrefix: string }) {
  const ctx = await newJourneyContext(browser, opts.noWebGL);
  const errors: string[] = [];
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));

  // 1. Landing -> Compare with the Central City demo.
  await page.goto("/");
  await page.getByRole("button", { name: "Explore Two Real Trails →" }).click();
  await page.waitForURL(/\/compare/, { timeout: 60_000 });
  await expect(page.getByTestId("headline")).toContainText("Same start and finish.", { timeout: 60_000 });
  await expect(page.getByTestId("headline")).toContainText(
    "passes 4 m from a Mine Shaft recorded on the USGS Central City 1972 map",
  );

  // Map surface matches the mode under test. Scoped to the compare map: the landing page's
  // evidence map stays mounted (hidden) after navigation and must not be counted here.
  const compareMap = page.getByRole("region", { name: "Shared map of both routes" });
  if (opts.noWebGL) {
    await expect(compareMap.getByTestId("svg-map")).toBeVisible({ timeout: 30_000 });
    await expect(compareMap.locator("canvas")).toHaveCount(0);
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.join(SHOTS, `${opts.shotPrefix}-compare.png`), fullPage: true });
  } else {
    await expect(compareMap.getByTestId("svg-map")).toHaveCount(0);
  }

  // 2. Click the recorded shaft: evidence line and 4 m label appear.
  await page.getByRole("button", { name: /Mine Shaft/ }).first().click();
  await expect(page.getByTestId("evidence-note")).toContainText("4 m from Route A");
  await expect(page.getByText("4 m", { exact: true }).first()).toBeVisible({ timeout: 30_000 });
  // The measured line is only ~4 m long at this zoom (a ~2 px box), so check it is drawn, not its size.
  if (opts.noWebGL) await expect(page.getByTestId("evidence-line")).toBeAttached();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(SHOTS, `${opts.shotPrefix}-compare-evidence.png`), fullPage: true });

  // 3. Create the shareable report and keep its permalink.
  await page.getByTestId("create-report").click();
  await page.waitForURL(/\/report#z=/, { timeout: 30_000 });
  const link = page.url();

  // 4. Open the link in a fresh context with no storage.
  const fresh = await newJourneyContext(browser, opts.noWebGL);
  const report = await fresh.newPage();
  report.on("pageerror", (e) => errors.push("report pageerror: " + e.message));
  await report.goto(link);
  await expect(report.getByTestId("report-headline")).toContainText("passes 4 m from a Mine Shaft", {
    timeout: 60_000,
  });
  await expect(report.getByRole("link", { name: /View USGS source record/ }).first()).toHaveAttribute(
    "href",
    /objectid%3D202224/,
  );
  await expect(report.getByTestId("data-check-date")).toContainText("USGS mine data queried");
  await expect(report.getByText("Built by Neeraj Kumar").first()).toBeVisible();
  if (opts.noWebGL) await expect(report.getByTestId("svg-map")).toBeVisible({ timeout: 30_000 });
  await report.waitForTimeout(1500);
  await report.screenshot({ path: path.join(SHOTS, `${opts.shotPrefix}-report.png`), fullPage: true });
  await fresh.close();
  await ctx.close();

  expect(errors, "page errors").toEqual([]);
}
