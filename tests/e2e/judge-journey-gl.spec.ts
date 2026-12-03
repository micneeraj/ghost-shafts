// Judge journey with WebGL available (normal browser).
import { test } from "@playwright/test";
import { runJourney } from "./journey";

test("judge journey: compare -> shaft evidence -> shareable report (WebGL)", async ({ browser }) => {
  await runJourney(browser, { noWebGL: false, shotPrefix: "10-gl" });
});
