import { routeLengthMeters } from "./geo";
import { tierNoun } from "./severity";
import { traceSentence } from "./wording";
import type { MatchedFeature, RouteLike, Tier } from "./types";

export interface RouteSummary {
  routeName: string;
  lengthKm: number;
  total: number;
  counts: Record<Tier, number>;
  nearestTier1M: number | null;
  text: string;
}

export const NO_FEATURES_TEXT = "0 records within 50 m in the USGS dataset. This does not mean there are no mines.";

const round2 = (n: number): number => Math.round(n * 100) / 100;

export function summarizeRoute(route: RouteLike & { name: string }, matches: MatchedFeature[]): RouteSummary {
  const lengthKm = round2(routeLengthMeters(route.segments) / 1000);
  const counts: Record<Tier, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const m of matches) counts[m.tier]++;
  const tier1 = matches.filter((m) => m.tier === 1);
  const nearestTier1 = tier1[0] ?? null; // matches are pre-sorted by distance within tier
  const nearestTier1M = nearestTier1 ? nearestTier1.distanceM : null;

  let text: string;
  if (matches.length === 0) {
    text = NO_FEATURES_TEXT;
  } else {
    const parts: string[] = [];
    for (const t of [1, 2, 3, 4] as Tier[]) {
      if (counts[t] > 0) parts.push(`${counts[t]} ${tierNoun(t, counts[t])}`);
    }
    text = `${matches.length} recorded feature${matches.length === 1 ? "" : "s"} within 50 m: ${parts.join(", ")}.`;
    if (nearestTier1) text += " " + traceSentence(nearestTier1);
  }
  return { routeName: route.name, lengthKm, total: matches.length, counts, nearestTier1M, text };
}

