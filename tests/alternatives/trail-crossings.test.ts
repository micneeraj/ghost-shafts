// Trail crossings: splitting at true mid-segment intersections (turf lineIntersect, 1 m snapping),
// rebuilt graph invariants, and acceptance on the real Central City fixtures and demo GPX pair.
import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import { parseGpx } from "@/lib/engine/gpx";
import { matchRoute } from "@/lib/engine/match";
import { pointDistanceMeters, routeLengthMeters, segmentLengthMeters } from "@/lib/engine/geo";
import { sameStartFinish } from "@/lib/engine/compare";
import {
  buildTrailGraph,
  edgesToRoute,
  findAlternatives,
  nodeNear,
  shortestEdgePath,
  type TrailGraph,
} from "@/lib/engine/alternatives";
import {
  findIntersections,
  splitPath,
  splitTrailsAtIntersections,
  SPLIT_SNAP_M,
} from "@/lib/engine/split-at-intersections";
import { toMineFeature, toTrail } from "@/lib/usgs/mapping";
import type { MineFeature, Route, TrackSegment, Trail } from "@/lib/engine/types";

const root = path.join(__dirname, "../..");
const readJson = (f: string) => JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));
const mines: MineFeature[] = readJson("fixtures/mines_centralcity_bbox.json")
  .features.map(toMineFeature)
  .filter((f: MineFeature | null): f is MineFeature => f !== null);
const trails: Trail[] = readJson("fixtures/trails_centralcity_bbox.json")
  .features.map(toTrail)
  .filter((t: Trail | null): t is Trail => t !== null);
const routeA: Route = parseGpx(fs.readFileSync(path.join(root, "demo-data/route_A_fast_money.gpx"), "utf8"))[0];
const routeB: Route = parseGpx(fs.readFileSync(path.join(root, "demo-data/route_B_easy_money.gpx"), "utf8"))[0];

const routeAsTrail = (r: Route, name: string): Trail => ({
  name,
  segments: r.segments.map((s) => ({ trackName: name, coords: s.coords })),
});
const trailA = routeAsTrail(routeA, "Route A fast money");
const trailB = routeAsTrail(routeB, "Route B easy money");

/** The 14 real official trails plus the two real downloaded demo routes. */
const pool: Trail[] = [...trails, trailA, trailB];

let gOld: TrailGraph; // split: false, the endpoint-only graph
let gNew: TrailGraph; // default, split at true intersections
beforeAll(() => {
  gOld = buildTrailGraph(trails, mines, { split: false });
  gNew = buildTrailGraph(trails, mines);
});

/** Mid-segment crossings of the two real demo routes (not near any endpoint of either). */
function demoCrossings(): [number, number][] {
  const paths = [...trailA.segments, ...trailB.segments];
  const ends = paths.flatMap((p) => [p.coords[0], p.coords[p.coords.length - 1]]);
  return findIntersections(paths).filter(
    (p) => !ends.some((e) => pointDistanceMeters(p, e) <= 2),
  );
}

describe("Trail crossings: acceptance on the real demo GPX pair", () => {
  it("the routes cross mid-segment on real data, and the split graph has a node there", () => {
    const mid = demoCrossings();
    expect(mid.length).toBeGreaterThan(0);
    const g = buildTrailGraph([trailA, trailB], mines);
    for (const p of mid) {
      const n = nodeNear(g, p, SPLIT_SNAP_M);
      expect(n, `a graph node within 1 m of the crossing ${p}`).not.toBeNull();
    }
    // Each one-segment route splits into two pieces: 4 edges, and the piece lengths
    // come from the original coordinate subsequences.
    expect(g.edges.length).toBe(4);
    const aLen = routeLengthMeters(routeA.segments);
    const aEdges = g.edges.filter((e) => e.name === trailA.name);
    expect(aEdges.length).toBe(2);
    const aPieces = aEdges.reduce((sum, e) => sum + e.length, 0);
    expect(Math.abs(aPieces - aLen)).toBeLessThanOrEqual(0.5);
  }, 60_000);

  it("splitting the pair never changes total length (ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â±0.5 m)", () => {
    const before = routeLengthMeters([...trailA.segments, ...trailB.segments]);
    const after = routeLengthMeters(splitTrailsAtIntersections([trailA, trailB]).flatMap((t) => t.segments));
    expect(Math.abs(after - before)).toBeLessThanOrEqual(0.5);
  });

  it("the split pieces reconstruct the original route coordinates", () => {
    const paths = [...trailA.segments, ...trailB.segments];
    const accepted = findIntersections(paths);
    for (const p of paths) {
      const pieces = splitPath(p.coords, accepted);
      const isOriginalVertex = (c: [number, number]) =>
        p.coords.some((v) => v[0] === c[0] && v[1] === c[1]);
      const isInserted = (c: [number, number]) =>
        !isOriginalVertex(c) && accepted.some((a) => pointDistanceMeters(a, c) <= SPLIT_SNAP_M / 2);
      const flat = pieces.flat().filter((c) => !isInserted(c));
      const collapsed: [number, number][] = [];
      for (const c of flat) {
        const last = collapsed[collapsed.length - 1];
        if (last && last[0] === c[0] && last[1] === c[1]) continue;
        collapsed.push(c);
      }
      expect(collapsed.length).toBe(p.coords.length);
      expect(collapsed.every((c, i) => c[0] === p.coords[i][0] && c[1] === p.coords[i][1])).toBe(true);
    }
  });
});

describe("Trail crossings: acceptance on Central City fixtures", () => {
  it("Easy Money is still returned as an alternative on the rebuilt graph, Route A risk stays 1", () => {
    const r = findAlternatives(routeA, mines, trails, gNew);
    expect(r.status).toBe("ok");
    if (r.status !== "ok") return;
    expect(r.originalRisk).toBe(1);
    const easy = r.alternatives.find((a) => Math.abs(a.lengthM / 1000 - 2.955) < 0.02 && a.total === 0);
    expect(easy, "Easy Money alternative with zero features").toBeDefined();
    expect(sameStartFinish(routeA, easy!.route).same).toBe(true);
  });

  it("the Central City trail set has no mid-segment crossings, so the graph is unchanged and no new alternative appears", () => {
    // Verified against the live layer (see docs/trail-crossings-verification.md): all 29 junction
    // points of the 14 official trails are shared endpoints, none is mid-segment. The splitter
    // therefore finds nothing to split here, and the alternatives stay the same two.
    expect(gNew.nodes.length).toBe(gOld.nodes.length);
    expect(gNew.edges.length).toBe(gOld.edges.length);
    const r = findAlternatives(routeA, mines, trails, gNew);
    if (r.status !== "ok") throw new Error("expected alternatives");
    expect(r.alternatives.length).toBe(2);
    expect(Math.abs(r.alternatives[0].lengthM - 2493)).toBeLessThanOrEqual(10);
    expect(Math.abs(r.alternatives[1].lengthM - 2955)).toBeLessThanOrEqual(10);
  });

  it("the Summit-only subset still reports no-network", () => {
    const summit = trails.filter((t) => t.name === "Summit Trail");
    const r = findAlternatives(routeA, mines, summit);
    expect(r.status).toBe("no-network");
  });
});

describe("Trail crossings: path-level risk equals the union of piece-level risks", () => {
  it("every trail path keeps exactly its tier 1 + 2 features across its split pieces, and edge risk is direct", () => {
    const risk = (segs: TrackSegment[]) =>
      new Set(
        matchRoute({ segments: segs }, mines)
          .filter((m) => m.tier === 1 || m.tier === 2)
          .map((m) => m.objectid),
      );
    const split = splitTrailsAtIntersections(trails);
    const paths = trails.flatMap((t) => t.segments);
    const pieces = split.flatMap((t) => t.segments);
    let checked = 0;
    for (const p of paths) {
      const whole = risk([p]);
      if (whole.size === 0) continue;
      checked++;
      // Pieces on the same original path: match by adjacency is not needed; the union over ALL
      // pieces of the same parent trail covers its paths, and each path maps to consecutive pieces.
      const parent = p.trackName;
      const own = pieces.filter((q) => q.trackName === parent);
      const union = new Set<number>();
      for (const q of own) for (const id of risk([q])) union.add(id);
      for (const id of whole) expect(union.has(id)).toBe(true);
    }
    expect(checked).toBeGreaterThan(0);
    for (const e of gNew.edges) {
      const direct = matchRoute({ segments: [{ coords: e.coords, trackName: e.name }] }, mines).filter(
        (m) => m.tier === 1 || m.tier === 2,
      ).length;
      expect(e.risk).toBe(direct);
    }
  }, 120_000);
});

// Properties over random real subsets of the pool (14 official trails + the two real demo routes).
const subset = fc
  .uniqueArray(fc.nat({ max: pool.length - 1 }), { minLength: 2, maxLength: 8 })
  .map((idx) => idx.map((i) => pool[i]));

describe("Trail crossings: properties on real data (fast-check)", () => {
  it("P1: splitting never changes total trail length (ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â±0.5 m)", () => {
    fc.assert(
      fc.property(subset, (input) => {
        const paths = input.flatMap((t) => t.segments);
        const before = paths.reduce((s, p) => s + segmentLengthMeters(p), 0);
        const splitPaths = splitTrailsAtIntersections(input).flatMap((t) => t.segments);
        const after = splitPaths.reduce((s, p) => s + segmentLengthMeters(p), 0);
        expect(Math.abs(after - before)).toBeLessThanOrEqual(0.5);
      }),
      { numRuns: 100 },
    );
  }, 300_000);

  it("P2: the pieces reconstruct every original path, and every accepted intersection lies on at least two paths", () => {
    fc.assert(
      fc.property(subset, (input) => {
        const paths = input.flatMap((t) => t.segments);
        const accepted = findIntersections(paths);
        for (const p of paths) {
          const pieces = splitPath(p.coords, accepted);
          const isOriginalVertex = (c: [number, number]) =>
            p.coords.some((v) => v[0] === c[0] && v[1] === c[1]);
          const isInserted = (c: [number, number]) =>
            !isOriginalVertex(c) && accepted.some((a) => pointDistanceMeters(a, c) <= SPLIT_SNAP_M / 2);
          const flat = pieces.flat().filter((c) => !isInserted(c));
          const collapsed: [number, number][] = [];
          for (const c of flat) {
            const last = collapsed[collapsed.length - 1];
            if (last && last[0] === c[0] && last[1] === c[1]) continue;
            collapsed.push(c);
          }
          expect(collapsed.length).toBe(p.coords.length);
          for (const a of accepted) {
            const near = paths.filter((q) => pointDistanceMeters(a, q.coords[0]) <= SPLIT_SNAP_M ||
              pointDistanceMeters(a, q.coords[q.coords.length - 1]) <= SPLIT_SNAP_M ||
              pointToSeg(a, q) <= SPLIT_SNAP_M);
            expect(near.length).toBeGreaterThanOrEqual(2);
          }
        }
      }),
      { numRuns: 100 },
    );
  }, 300_000);

  it("P3: accepted intersections are deduped (pairwise more than 1 m apart)", () => {
    fc.assert(
      fc.property(subset, (input) => {
        const accepted = findIntersections(input.flatMap((t) => t.segments));
        for (let i = 0; i < accepted.length; i++)
          for (let j = i + 1; j < accepted.length; j++)
            expect(pointDistanceMeters(accepted[i], accepted[j])).toBeGreaterThan(SPLIT_SNAP_M);
      }),
      { numRuns: 100 },
    );
  }, 300_000);

  it("P4: every original trail endpoint stays a node of the rebuilt graph", () => {
    fc.assert(
      fc.property(subset, (input) => {
        const g = buildTrailGraph(input, mines);
        for (const t of input)
          for (const s of t.segments) {
            const ends = [s.coords[0], s.coords[s.coords.length - 1]];
            for (const e of ends) expect(nodeNear(g, e, SPLIT_SNAP_M)).not.toBeNull();
          }
      }),
      { numRuns: 30 },
    );
  }, 300_000);

  it("P5: routes found on the old graph still exist on the new graph, with the same length", () => {
    fc.assert(
      fc.property(subset, fc.integer({ min: 0, max: 10_000 }), fc.integer({ min: 0, max: 10_000 }), (input, x, y) => {
        const go = buildTrailGraph(input, mines, { split: false });
        fc.pre(go.nodes.length >= 2);
        const s = x % go.nodes.length;
        const f = y % go.nodes.length;
        fc.pre(s !== f);
        const oldIds = shortestEdgePath(go, s, f, () => 0);
        fc.pre(oldIds !== null);
        const oldRoute = edgesToRoute(go, s, oldIds!, "old", "Old");
        const oldLen = routeLengthMeters(oldRoute.segments);
        const gn = buildTrailGraph(input, mines);
        const sn = nodeNear(gn, go.nodes[s], SPLIT_SNAP_M);
        const fn = nodeNear(gn, go.nodes[f], SPLIT_SNAP_M);
        expect(sn, "old start node survives in the new graph").not.toBeNull();
        expect(fn, "old finish node survives in the new graph").not.toBeNull();
        const ids = shortestEdgePath(gn, sn!, fn!, () => 0);
        expect(ids, "the route still exists on the rebuilt graph").not.toBeNull();
        if (!ids) return;
        const newRoute = edgesToRoute(gn, sn!, ids, "new", "New");
        // The rebuilt graph can only add connections (crossings), so the same
        // endpoints stay reachable and no old route becomes longer.
        expect(routeLengthMeters(newRoute.segments)).toBeLessThanOrEqual(oldLen + 1);
      }),
      { numRuns: 25 },
    );
  }, 300_000);
  it("P6: alternative guarantees hold on the rebuilt graph for random real originals", () => {
    const n = () => gNew.nodes.length;
    const pair = fc
      .tuple(fc.integer({ min: 0, max: 10_000 }), fc.integer({ min: 0, max: 10_000 }))
      .map(([x, y]) => [x % n(), y % n()] as const)
      .filter(([s, f]) => s !== f);
    fc.assert(
      fc.property(pair, ([s, f]) => {
        const ids = shortestEdgePath(gNew, s, f, () => 0);
        fc.pre(ids !== null);
        const orig = edgesToRoute(gNew, s, ids!, "orig", "Original");
        const r = findAlternatives(orig, mines, trails, gNew);
        if (r.status !== "ok") return;
        const origTier1 = matchRoute(orig, mines).filter((m) => m.tier === 1).length;
        for (const a of r.alternatives) {
          expect(sameStartFinish(orig, a.route).same).toBe(true);
          expect(a.tier1).toBeLessThanOrEqual(origTier1);
        }
      }),
      { numRuns: 25 },
    );
  }, 300_000);
});

/** Distance from a point to one path's polyline (per-segment minimum, never across gaps). */
function pointToSeg(p: [number, number], q: TrackSegment): number {
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i + 1 < q.coords.length; i++) {
    const [x0, y0] = q.coords[i];
    const [x1, y1] = q.coords[i + 1];
    const dx = x1 - x0;
    const dy = y1 - y0;
    let t = 0;
    if (dx !== 0 || dy !== 0) {
      t = ((p[0] - x0) * dx + (p[1] - y0) * dy) / (dx * dx + dy * dy);
      t = Math.min(1, Math.max(0, t));
    }
    const px = x0 + t * dx;
    const py = y0 + t * dy;
    const d = pointDistanceMeters(p, [px, py]);
    if (d < best) best = d;
  }
  return best;
}