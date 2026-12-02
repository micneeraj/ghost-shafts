import type { MatchedFeature } from "./types";

/** Plain-language count for one route, built only from real matches. */
export function describeRouteFindings(name: string, matches: MatchedFeature[]): string {
  if (matches.length === 0) return `${name}: none.`;
  if (matches.length === 1) {
    const m = matches[0];
    return `${name}: 1 recorded ${m.ftr_type.toLowerCase()} ${Math.round(m.distanceM)} m from the trail.`;
  }
  const nearest = matches[0];
  return `${name}: ${matches.length} recorded features. Nearest is a ${nearest.ftr_type.toLowerCase()} ${Math.round(nearest.distanceM)} m away.`;
}
