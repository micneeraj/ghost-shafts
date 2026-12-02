import { paddedBBox, pointToSegmentsMeters } from "./geo";
import { bandFor, tierFor } from "./severity";
import type { MatchedFeature, MineFeature, RouteLike } from "./types";

export const MATCH_RADIUS_M = 50;

/**
 * Returns the USGS features whose recorded map point lies within `radiusM`
 * metres of ANY segment of the route. Each objectid appears once with the
 * minimum distance across segments. Sorted by tier, then distance.
 */
export function matchRoute(
  route: RouteLike,
  features: MineFeature[],
  radiusM: number = MATCH_RADIUS_M,
): MatchedFeature[] {
  const seen = new Map<number, MineFeature>();
  for (const f of features) if (!seen.has(f.objectid)) seen.set(f.objectid, f);

  // Cheap prefilter: skip features outside the route box padded by twice the radius.
  const [minX, minY, maxX, maxY] = paddedBBox(route.segments, radiusM * 2);
  const out: MatchedFeature[] = [];
  for (const f of seen.values()) {
    if (f.lon < minX || f.lon > maxX || f.lat < minY || f.lat > maxY) continue;
    const d = pointToSegmentsMeters([f.lon, f.lat], route.segments);
    if (d <= radiusM) {
      out.push({ ...f, distanceM: round2(d), tier: tierFor(f.ftr_type), band: bandFor(d) });
    }
  }
  return sortMatches(out);
}

export function sortMatches(list: MatchedFeature[]): MatchedFeature[] {
  return [...list].sort((a, b) => a.tier - b.tier || a.distanceM - b.distanceM || a.objectid - b.objectid);
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
