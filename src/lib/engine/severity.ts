import type { DistanceBand, Tier } from "./types";

/**
 * Tier 1: shafts (Mine Shaft, Air Shaft, Vertical Shaft...). Tier 2: adits.
 * Tier 3: prospect pits. Tier 4: everything else (quarry, dump, tailings...).
 */
export function tierFor(ftrType: string): Tier {
  const t = ftrType.toLowerCase();
  if (t.includes("shaft")) return 1;
  if (t === "adit") return 2;
  if (t.includes("prospect pit")) return 3;
  return 4;
}

export function bandFor(distanceM: number): DistanceBand {
  if (distanceM < 10) return "under10";
  if (distanceM <= 25) return "10to25";
  return "25to50";
}

export const TIER_LABEL: Record<Tier, string> = {
  1: "Shafts",
  2: "Adits",
  3: "Prospect pits",
  4: "Other recorded features",
};

export const BAND_LABEL: Record<DistanceBand, string> = {
  under10: "under 10 m",
  "10to25": "10 to 25 m",
  "25to50": "25 to 50 m",
};

/** Singular/plural noun for a count of features in one tier. */
export function tierNoun(tier: Tier, n: number): string {
  const one = n === 1;
  switch (tier) {
    case 1:
      return one ? "shaft" : "shafts";
    case 2:
      return one ? "adit" : "adits";
    case 3:
      return one ? "prospect pit" : "prospect pits";
    default:
      return one ? "other feature" : "other features";
  }
}
