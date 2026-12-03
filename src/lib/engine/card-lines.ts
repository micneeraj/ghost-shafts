import { tierNoun } from "./severity";
import type { MatchedFeature, Tier } from "./types";
import type { RouteSummary } from "./summary";

type SummaryLike = Pick<RouteSummary, "lengthKm" | "counts" | "total">;
type ProximityLike = Pick<MatchedFeature, "distanceM" | "topo_name" | "topo_date" | "topo_scale">;

/**
 * The largest line on a route card, e.g. "1.85 km · 1 recorded shaft" or
 * "2.96 km · 0 recorded features". Built only from the summary numbers.
 */
export function statLine(summary: SummaryLike): string {
  const shafts = summary.counts[1];
  if (shafts > 0) {
    return `${summary.lengthKm.toFixed(2)} km · ${shafts} recorded ${tierNoun(1, shafts)}`;
  }
  return `${summary.lengthKm.toFixed(2)} km · ${summary.total} recorded feature${summary.total === 1 ? "" : "s"}`;
}

/** One tier's count with the correctly pluralised noun, e.g. "1 shaft" or "2 adits". */
export function tierPart(tier: Tier, n: number): string {
  return `${n} ${tierNoun(tier, n)}`;
}

/** Compact non-zero tier breakdown, e.g. "1 shaft · 2 adits". Empty string when nothing matched. */
export function compactTierLine(summary: Pick<RouteSummary, "counts">): string {
  const parts: string[] = [];
  for (const t of [1, 2, 3, 4] as Tier[]) {
    const n = summary.counts[t];
    if (n > 0) parts.push(tierPart(t, n));
  }
  return parts.join(" · ");
}

/** The provenance line under the card holding the nearest tier-1 feature. */
export function proximityLine(feature: ProximityLike): string {
  return `${Math.round(feature.distanceM)} m from the route · ${feature.topo_name} ${feature.topo_date} (1:${feature.topo_scale}) · condition today unknown`;
}

