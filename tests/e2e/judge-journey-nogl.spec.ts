// Judge journey with WebGL disabled: the SVG fallback must carry the whole journey.
import { test } from "@playwright/test";
import { runJourney } from "./journey";

test("judge journey: compare -> shaft evidence -> shareable report (no WebGL, SVG fallback)", async ({ browser }) => {
  await runJourney(browser, { noWebGL: true, shotPrefix: "12-nogl" });
});
