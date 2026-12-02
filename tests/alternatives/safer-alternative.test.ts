// Safer Alternative: real-data acceptance tests and property tests on the real Central City trail graph.
import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import { parseGpx } from "@/lib/engine/gpx";
import { matchRoute } from "@/lib/engine/match";
import { routeLengthMeters } from "@/lib/engine/geo";
import { sameStartFinish } from "@/lib/engine/compare";
import {
  buildTrailGraph,
  edgesToRoute,
  findAlternatives,
  shortestEdgePath,
  type TrailGraph,
} from "@/lib/engine/alternatives";
import { toMineFeature, toTrail } from "@/lib/usgs/mapping";
import type { MineFeature, Route, Trail } from "@/lib/engine/types";

const root = path.join(__dirname, "../..");
const readJson = (f: string) => JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));
const mines: MineFeature[] = readJson("fixtures/mines_centralcity_bbox.json")
  .features.map(toMineFeature)
  .filter((f: MineFeature | null): f is MineFeature => f !== null);
const trails: Trail[] = readJson("fixtures/trails_centralcity_bbox.json")
  .features.map(toTrail)
  .filter((t: Trail | null): t is Trail => t !== null);
const routeA: Route = parseGpx(fs.readFileSync(path.join(root, "demo-data/route_A_fast_money.gpx"), "utf8"))[0];

let graph: TrailGraph;
beforeAll(() => {
  graph = buildTrailGraph(trails, mines);
});

describe("Safer Alternative: acceptance on Central City fixtures", () => {
  it("Route A gets the Easy Money path (≈2.96 km, 0 features) as an alternative", () => {
    const r = findAlternatives(routeA, mines, trails, graph);
    expect(r.status).toBe("ok");
    if (r.status !== "ok") return;
    expect(r.originalRisk).toBe(1); // Route A's shaft (objectid 202224) is tier 1
    const easy = r.alternatives.find((a) => Math.abs(a.lengthM / 1000 - 2.956) < 0.02 && a.total === 0);
    expect(easy, "Easy Money-length alternative with zero features").toBeDefined();
    expect(sameStartFinish(routeA, easy!.route).same).toBe(true);
  });

  it("every alternative is strictly safer than the original on tier 1 + 2 counts", () => {
    const r = findAlternatives(routeA, mines, trails, graph);
    if (r.status !== "ok") throw new Error("expected alternatives");
    expect(r.alternatives.length).toBeGreaterThan(0);
    expect(r.alternatives.length).toBeLessThanOrEqual(2);
    for (const a of r.alternatives) expect(a.tier1 + a.tier2).toBeLessThan(r.originalRisk);
  });

  it("reports no-network when the trail subset does not reach the route's ends", () => {
    const summit = trails.filter((t) => t.name === "Summit Trail");
    const r = findAlternatives(routeA, mines, summit);
    expect(r.status).toBe("no-network");
  });
});

/** Original route = a real shortest path on the trail graph between two real trail nodes. */
function pathBetween(s: number, f: number): Route | null {
  const ids = shortestEdgePath(graph, s, f, () => 0);
  return ids ? edgesToRoute(graph, s, ids, "orig", "Original") : null;
}

describe("Safer Alternative: properties (real trail graph, random node pairs)", () => {
  const n = () => graph.nodes.length;
  const pair = fc
    .tuple(fc.integer({ min: 0, max: 10_000 }), fc.integer({ min: 0, max: 10_000 }))
    .map(([x, y]) => [x % n(), y % n()] as const)
    .filter(([s, f]) => s !== f);

  it("an alternative always has the same start and finish (within 30 m) as the original", () => {
    fc.assert(
      fc.property(pair, ([s, f]) => {
        const orig = pathBetween(s, f);
        fc.pre(orig !== null);
        const r = findAlternatives(orig!, mines, trails, graph);
        if (r.status !== "ok") return;
        for (const a of r.alternatives) {
          const same = sameStartFinish(orig!, a.route);
          expect(same.same).toBe(true);
          expect(same.startGapM).toBeLessThanOrEqual(30);
          expect(same.finishGapM).toBeLessThanOrEqual(30);
        }
      }),
      { numRuns: 25 },
    );
  });

  it("an alternative never has more tier-1 (shaft) features than the original", () => {
    fc.assert(
      fc.property(pair, ([s, f]) => {
        const orig = pathBetween(s, f);
        fc.pre(orig !== null);
        const origTier1 = matchRoute(orig!, mines).filter((m) => m.tier === 1).length;
        const r = findAlternatives(orig!, mines, trails, graph);
        if (r.status !== "ok") return;
        for (const a of r.alternatives) {
          expect(a.tier1).toBeLessThanOrEqual(origTier1);
          expect(routeLengthMeters(a.route.segments)).toBeGreaterThan(0);
        }
      }),
      { numRuns: 25 },
    );
  });
});
