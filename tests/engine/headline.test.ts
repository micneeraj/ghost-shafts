import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { comparisonHeadline, type HeadlineInput, type RouteSide } from "@/lib/engine/headline";

// Feature: judge-journey, Property 1: Headline reflects engine outputs
describe("Property 1: headline reflects engine outputs", () => {
  const sideArb = (name: string) =>
    fc.record({
      name: fc.constant(name),
      lengthKm: fc.double({ min: 0.1, max: 40, noNaN: true }),
      total: fc.nat(20),
      tier1Count: fc.nat(10),
      nearest: fc.option(
        fc.record({
          objectid: fc.nat(500000),
          ftr_type: fc.constantFrom("Mine Shaft", "Air Shaft", "Adit"),
          topo_name: fc.constantFrom("Central City", "Blackhawk"),
          topo_date: fc.constantFrom(1879, 1972, 1994),
          topo_scale: fc.constantFrom("24000", "62500"),
          distanceM: fc.double({ min: 0.5, max: 49.9, noNaN: true }),
        }),
        { nil: undefined },
      ),
    });

  const inputArb = fc
    .record({
      sameEnds: fc.boolean(),
      a: sideArb("Route A — Fast Money + Hard Money"),
      b: sideArb("Route B — Easy Money"),
    })
    .map((r) => r as unknown as HeadlineInput);

  const tier1Of = (s: RouteSide) => s.tier1Count;

  it("substitutes every engine value and takes the right branch", () => {
    const property = fc.property(inputArb, (input) => {
      const { headline, support } = comparisonHeadline(input);
      const shorter = input.a.lengthKm <= input.b.lengthKm ? input.a : input.b;
      const longer = input.a.lengthKm <= input.b.lengthKm ? input.b : input.a;

      expect(headline).toContain(input.sameEnds ? "Same start and finish." : "Different start or finish.");
      if (shorter.nearest) {
        expect(headline).toContain(`${Math.round(shorter.nearest.distanceM)} m`);
        expect(headline).toContain(shorter.nearest.ftr_type);
        expect(headline).toContain(shorter.nearest.topo_name);
        expect(headline).toContain(String(shorter.nearest.topo_date));
      } else if (longer.nearest) {
        expect(headline).toContain(`${Math.round(longer.nearest.distanceM)} m`);
        expect(headline).toContain("The shorter ride has no tier-1 record within 50 m.");
      } else {
        expect(headline).toContain("Neither ride passes a recorded shaft");
      }
      expect(support).toContain(input.a.name);
      expect(support).toContain(input.b.name);
      expect(support).toContain(`${tier1Of(input.a) > 0 ? tier1Of(input.a) : input.a.total}`);
    });
    fc.assert(property, { numRuns: 100 });
  });

  it("mutating one engine field changes the headline or support", () => {
    const base: HeadlineInput = {
      sameEnds: true,
      a: {
        name: "Route A",
        lengthKm: 1.85,
        total: 1,
        tier1Count: 1,
        nearest: {
          objectid: 202224,
          ftr_type: "Mine Shaft",
          topo_name: "Central City",
          topo_date: 1972,
          topo_scale: "24000",
          distanceM: 4.2,
        },
      },
      b: { name: "Route B", lengthKm: 2.96, total: 0, tier1Count: 0, nearest: null },
    };
    const out = comparisonHeadline(base);
    expect(out.headline).toContain("4 m");
    expect(out.headline).toContain("Mine Shaft");
    expect(out.headline).toContain("Central City 1972");

    const mutated: HeadlineInput = {
      ...base,
      a: { ...base.a, nearest: { ...base.a.nearest!, distanceM: 9.6, topo_name: "Blackhawk" } },
    };
    const out2 = comparisonHeadline(mutated);
    expect(out2.headline).not.toBe(out.headline);

    const swappedLengths: HeadlineInput = {
      ...base,
      a: { ...base.a, lengthKm: 3.5 },
      b: { ...base.b, lengthKm: 2.0 },
    };
    expect(comparisonHeadline(swappedLengths).headline).not.toBe(out.headline);

    const countChanged: HeadlineInput = { ...base, b: { ...base.b, total: 2 } };
    expect(comparisonHeadline(countChanged).support).not.toBe(out.support);
  });

  it("module source contains no hard-coded demo numbers (Requirement 6.3)", () => {
    const source = readFileSync(resolve("src/lib/engine/headline.ts"), "utf8");
    for (const literal of ["4 m", "1.85", "2.96", "202224", "Central City 1972"]) {
      expect(source).not.toContain(literal);
    }
  });
});
