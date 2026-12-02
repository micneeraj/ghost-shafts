import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { matchRoute } from "@/lib/engine/match";
import { pointToSegmentsMeters } from "@/lib/engine/geo";
import type { MineFeature, Route, TrackSegment } from "@/lib/engine/types";

const BASE_LAT = 39.8,
  BASE_LON = -105.52;
const M_PER_DEG_LAT = 110_540;
const mPerDegLon = (lat: number) => 111_320 * Math.cos((lat * Math.PI) / 180);

/** Move a [lon,lat] by metres east (dx) and north (dy). */
const offset = (p: [number, number], dx: number, dy: number): [number, number] => [
  p[0] + dx / mPerDegLon(p[1]),
  p[1] + dy / M_PER_DEG_LAT,
];

function feature(id: number, p: [number, number]): MineFeature {
  return {
    objectid: id,
    ftr_type: "Mine Shaft",
    ftr_name: null,
    topo_name: "Central City",
    topo_date: 1972,
    topo_scale: "24000",
    gda_id: null,
    scanid: null,
    state: "CO",
    county: "Gilpin",
    lon: p[0],
    lat: p[1],
  };
}

/** A straight east-west trail of random length and bearing-free layout, starting at a random origin. */
const arbSegment = fc
  .record({
    x: fc.double({ min: -800, max: 800, noNaN: true }),
    y: fc.double({ min: -800, max: 800, noNaN: true }),
    len: fc.double({ min: 60, max: 600, noNaN: true }),
    steps: fc.integer({ min: 2, max: 8 }),
  })
  .map(({ x, y, len, steps }) => {
    const start: [number, number] = [BASE_LON, BASE_LAT];
    const o = offset(start, x, y);
    const coords: [number, number][] = [];
    for (let i = 0; i <= steps; i++) coords.push(offset(o, (len * i) / steps, 0.3 * Math.sin(i)));
    return { coords } as TrackSegment;
  });

const arbFeaturePoint = fc
  .record({ dx: fc.double({ min: -900, max: 900, noNaN: true }), dy: fc.double({ min: -900, max: 900, noNaN: true }) })
  .map(({ dx, dy }) => offset([BASE_LON, BASE_LAT], dx, dy));

const reverseRoute = (r: Route): Route => ({
  ...r,
  segments: [...r.segments].reverse().map((s) => ({ ...s, coords: [...s.coords].reverse() })),
});

describe("property: reversal invariance", () => {
  it("reversing a route gives the same objectids and distances (±0.5 m)", () => {
    fc.assert(
      fc.property(
        fc.array(arbSegment, { minLength: 1, maxLength: 3 }),
        fc.array(arbFeaturePoint, { minLength: 1, maxLength: 20 }),
        (segs, pts) => {
          const route: Route = { id: "r", name: "r", segments: segs };
          const feats = pts.map((p, i) => feature(i + 1, p));
          const fwd = matchRoute(route, feats);
          const rev = matchRoute(reverseRoute(route), feats);
          expect(rev.map((m) => m.objectid).sort()).toEqual(fwd.map((m) => m.objectid).sort());
          const byId = new Map(fwd.map((m) => [m.objectid, m.distanceM]));
          for (const m of rev) expect(Math.abs(m.distanceM - (byId.get(m.objectid) ?? NaN))).toBeLessThanOrEqual(0.5);
        },
      ),
      { numRuns: 60 },
    );
  });
});

describe("property: no phantom connector", () => {
  it("a feature near the gap between two segments (but far from both) never matches", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 300, max: 900, noNaN: true }), // gap length east
        fc.double({ min: -400, max: 400, noNaN: true }), // north offset of second segment
        (gap, north) => {
          const a = offset([BASE_LON, BASE_LAT], 0, 0);
          const a2 = offset(a, 40, 0);
          const b = offset(a2, gap, north);
          const b2 = offset(b, 40, 0);
          const route: Route = { id: "x", name: "x", segments: [{ coords: [a, a2] }, { coords: [b, b2] }] };
          // midpoint of the connector a2 -> b: far from both real segments when gap >= 300 m.
          const mid: [number, number] = [(a2[0] + b[0]) / 2, (a2[1] + b[1]) / 2];
          const d = pointToSegmentsMeters(mid, route.segments);
          fc.pre(d > 50);
          expect(matchRoute(route, [feature(9, mid)])).toHaveLength(0);
        },
      ),
      { numRuns: 80 },
    );
  });

  it("a single track with the same points DOES match the gap point (proves the test is meaningful)", () => {
    const a = offset([BASE_LON, BASE_LAT], 0, 0);
    const a2 = offset(a, 40, 0);
    const b = offset(a2, 500, 0);
    const mid: [number, number] = [(a2[0] + b[0]) / 2, (a2[1] + b[1]) / 2];
    const joined: Route = { id: "j", name: "j", segments: [{ coords: [a, a2, b] }] };
    expect(matchRoute(joined, [feature(9, mid)])).toHaveLength(1);
  });
});

describe("property: dedup", () => {
  it("a feature near two touching segments appears exactly once with the minimum distance", () => {
    fc.assert(
      fc.property(fc.double({ min: 1, max: 45, noNaN: true }), (north) => {
        const j = offset([BASE_LON, BASE_LAT], 0, 0);
        const seg1 = { coords: [offset(j, -100, 0), j] };
        const seg2 = { coords: [j, offset(j, 100, 0)] };
        const p = offset(j, 20, north);
        const out = matchRoute({ id: "d", name: "d", segments: [seg1, seg2] }, [feature(5, p), feature(5, p)]);
        expect(out).toHaveLength(1);
        expect(out[0].distanceM).toBeCloseTo(pointToSegmentsMeters(p, [seg1, seg2]), 1);
      }),
      { numRuns: 50 },
    );
  });
});

describe("property: distance sanity", () => {
  it("moving a feature farther from the route never decreases its distance", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 200, noNaN: true }),
        fc.double({ min: 0, max: 200, noNaN: true }),
        (d1, extra) => {
          const seg = {
            coords: [offset([BASE_LON, BASE_LAT], 0, 0), offset([BASE_LON, BASE_LAT], 300, 0)] as [number, number][],
          };
          const near = offset([BASE_LON, BASE_LAT], 150, d1);
          const far = offset([BASE_LON, BASE_LAT], 150, d1 + extra);
          expect(pointToSegmentsMeters(far, [seg])).toBeGreaterThanOrEqual(pointToSegmentsMeters(near, [seg]) - 0.01);
        },
      ),
      { numRuns: 100 },
    );
  });
});
