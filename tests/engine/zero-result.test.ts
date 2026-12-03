import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { NO_FEATURES_TEXT, summarizeRoute } from "@/lib/engine/summary";

const ROOT = resolve(__dirname, "../..");
const EXACT = "0 records within 50 m in the USGS dataset. This does not mean there are no mines.";

// Feature: judge-journey, Property 6: Zero-result wording is uniform
describe("Property 6: zero-result wording is uniform", () => {
  it("uses the amended sentence exactly", () => {
    expect(NO_FEATURES_TEXT).toBe(EXACT);
  });

  it("every route with zero matches summarises to the same sentence", () => {
    fc.assert(
      fc.property(fc.double({ min: 0.05, max: 0.5, noNaN: true }), (dLat) => {
        const route = {
          id: "r",
          name: "Route",
          segments: [
            {
              coords: [
                [-105.5, 39.8],
                [-105.5, 39.8 + dLat],
              ],
            },
          ],
        } as unknown as Parameters<typeof summarizeRoute>[0];
        expect(summarizeRoute(route, []).text).toBe(EXACT);
      }),
      { numRuns: 100 },
    );
  });

  it("the Compare (ZeroResult) and Route Check summary paths both import the constant", () => {
    for (const f of ["src/components/ui-states.tsx", "src/components/route-summary-card.tsx"]) {
      const src = readFileSync(resolve(ROOT, f), "utf8");
      expect(src, f).toContain("NO_FEATURES_TEXT");
    }
  });
});
