// Real-data acceptance tests. Expected numbers come from the spec and must not be edited to pass.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseGpx } from "@/lib/engine/gpx";
import { matchRoute } from "@/lib/engine/match";
import { summarizeRoute } from "@/lib/engine/summary";
import { sameStartFinish } from "@/lib/engine/compare";
import { toMineFeature, toTrail } from "@/lib/usgs/mapping";
import type { MineFeature, Trail } from "@/lib/engine/types";

const root = path.join(__dirname, "../..");
const readJson = (f: string) => JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));
const loadRoute = (f: string) => parseGpx(fs.readFileSync(path.join(root, "demo-data", f), "utf8"))[0];

const mines: MineFeature[] = readJson("fixtures/mines_centralcity_bbox.json")
  .features.map(toMineFeature)
  .filter((f: MineFeature | null): f is MineFeature => f !== null);
const trails: Trail[] = readJson("fixtures/trails_centralcity_bbox.json")
  .features.map(toTrail)
  .filter((t: Trail | null): t is Trail => t !== null);

describe("Central City demo acceptance", () => {
  const routeA = loadRoute("route_A_fast_money.gpx");
  const routeB = loadRoute("route_B_easy_money.gpx");

  it("route A: exactly 1 feature, objectid 202224, Mine Shaft, Central City 1972, 4 m (±1)", () => {
    const m = matchRoute(routeA, mines);
    expect(m).toHaveLength(1);
    expect(m[0].objectid).toBe(202224);
    expect(m[0].ftr_type).toBe("Mine Shaft");
    expect(m[0].topo_name).toBe("Central City");
    expect(m[0].topo_date).toBe(1972);
    expect(Math.abs(Math.round(m[0].distanceM) - 4)).toBeLessThanOrEqual(1);
  });

  it("route A length ≈ 1.85 km", () => {
    expect(summarizeRoute(routeA, []).lengthKm).toBeCloseTo(1.85, 1);
  });

  it("route B: 0 features, length ≈ 2.96 km", () => {
    expect(matchRoute(routeB, mines)).toHaveLength(0);
    expect(summarizeRoute(routeB, []).lengthKm).toBeCloseTo(2.96, 1);
  });

  it("both routes share start and finish", () => {
    expect(sameStartFinish(routeA, routeB).same).toBe(true);
  });

  it("area scan: 14 distinct trail names, 13 with at least one feature within 50 m", () => {
    const byName = new Map<string, Trail["segments"]>();
    for (const t of trails) byName.set(t.name, [...(byName.get(t.name) ?? []), ...t.segments]);
    expect(byName.size).toBe(14);
    let withFeatures = 0;
    for (const segs of byName.values()) {
      if (matchRoute({ id: "t", name: "t", segments: segs }, mines).length > 0) withFeatures++;
    }
    expect(withFeatures).toBe(13);
  });

  it("Easy Money Trail is the clean one (0 features)", () => {
    const segs = trails.filter((t) => t.name === "Easy Money Trail").flatMap((t) => t.segments);
    expect(matchRoute({ id: "e", name: "e", segments: segs }, mines)).toHaveLength(0);
  });
});
