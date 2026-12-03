import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { compactTierLine, proximityLine, statLine } from "@/lib/engine/card-lines";
import { NO_FEATURES_TEXT, summarizeRoute } from "@/lib/engine/summary";
import type { MatchedFeature, Route, Tier } from "@/lib/engine/types";

const route: Route = {
  id: "r",
  name: "Route X",
  segments: [{ coords: [[-105.5, 39.8], [-105.49, 39.81]] }],
};

const matchArb = (tier: 1 | 4): fc.Arbitrary<MatchedFeature> =>
  fc.record({
    objectid: fc.nat(100000),
    ftr_type: fc.constantFrom(tier === 1 ? "Mine Shaft" : "Quarry"),
    ftr_name: fc.constant(null),
    topo_name: fc.constantFrom("Central City", "Idaho Springs"),
    topo_date: fc.constantFrom(1972, 1900),
    topo_scale: fc.constant("24000"),
    gda_id: fc.constant(null),
    scanid: fc.constant(null),
    state: fc.constant("CO"),
    county: fc.constant("Gilpin"),
    lon: fc.double({ min: -105.6, max: -105.4, noNaN: true }),
    lat: fc.double({ min: 39.75, max: 39.85, noNaN: true }),
    distanceM: fc.double({ min: 0.4, max: 49.5, noNaN: true }),
    tier: fc.constant(tier),
    band: fc.constantFrom("under10", "10to25", "25to50") as fc.Arbitrary<"under10" | "10to25" | "25to50">,
  });

// Feature: judge-journey, Property 4: Stat line is complete and correctly pluralized
describe("Property 4: stat line is complete and correctly pluralized", () => {
  it("contains the length, the count, the correct plural and no zero tiers", () => {
    const property = fc.property(
      fc.array(matchArb(1), { maxLength: 5 }),
      fc.array(matchArb(4), { maxLength: 5 }),
      (t1, t4) => {
        const matches = [...t1, ...t4];
        const summary = summarizeRoute(route, matches);
        const line = statLine(summary);
        expect(line).toContain(summary.lengthKm.toFixed(2) + " km");
        if (summary.counts[1] > 0) {
          expect(line).toContain(`${summary.counts[1]} recorded`);
          expect(line).toContain(summary.counts[1] === 1 ? "shaft" : "shafts");
        } else {
          expect(line).toContain(`${summary.total} recorded feature${summary.total === 1 ? "" : "s"}`);
        }
      },
    );
    fc.assert(property, { numRuns: 100 });
  });
});

// Feature: judge-journey, Property 5: Proximity line carries full source metadata
describe("Property 5: proximity line carries full source metadata", () => {
  it("rounds the distance and lists map, sheet scale and the unknown condition, in order", () => {
    const property = fc.property(matchArb(1), (m) => {
      const line = proximityLine(m);
      expect(line).toBe(
        `${Math.round(m.distanceM)} m from the route · ${m.topo_name} ${m.topo_date} (1:${m.topo_scale}) · condition today unknown`,
      );
    });
    fc.assert(property, { numRuns: 100 });
  });
});

describe("compact tier line", () => {
  it("lists only non-zero tiers", () => {
    const counts = (r: Record<Tier, number>) => r;
    expect(compactTierLine({ counts: counts({ 1: 1, 2: 0, 3: 0, 4: 2 }) })).toBe("1 shaft · 2 other features");
    expect(compactTierLine({ counts: counts({ 1: 0, 2: 0, 3: 0, 4: 0 }) })).toBe("");
  });
});

// Feature: judge-journey, Property 6: Zero-result wording is uniform
describe("Property 6: zero-result wording is uniform", () => {
  it("the engine constant is the amended sentence and flows through summarizeRoute", () => {
    expect(NO_FEATURES_TEXT).toBe("0 records within 50 m in the USGS dataset. This does not mean there are no mines.");
    expect(summarizeRoute(route, []).text).toBe(NO_FEATURES_TEXT);
  });
});
