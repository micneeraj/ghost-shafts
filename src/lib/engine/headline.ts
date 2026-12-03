import { tierNoun } from "./severity";

/** The tier-1 feature a headline is built from. */
export interface HeadlineFeature {
  objectid: number;
  ftr_type: string;
  topo_name: string;
  topo_date: number;
  topo_scale: string;
  /** Distance in metres from the recorded point to the route. */
  distanceM: number;
}

/** One side of the comparison. */
export interface RouteSide {
  name: string;
  lengthKm: number;
  /** All recorded features within 50 m. */
  total: number;
  /** Tier-1 (shaft) matches only. */
  tier1Count: number;
  /** The nearest tier-1 match, or null when there is none. */
  nearest: HeadlineFeature | null;
}

export interface HeadlineInput {
  sameEnds: boolean;
  a: RouteSide;
  b: RouteSide;
}

export interface Headline {
  headline: string;
  support: string;
}

const rounded = (n: number) => Math.round(n);

const sideCount = (s: RouteSide): string =>
  s.tier1Count > 0
    ? `${s.tier1Count} recorded ${tierNoun(1, s.tier1Count)}`
    : `${s.total} recorded feature${s.total === 1 ? "" : "s"}`;

/**
 * The Compare/Report decision sentence. Every number, name, map and distance
 * is substituted from the engine output; nothing is hard-coded.
 */
export function comparisonHeadline(input: HeadlineInput): Headline {
  const { sameEnds, a, b } = input;
  const shorter = a.lengthKm <= b.lengthKm ? a : b;
  const longer = a.lengthKm <= b.lengthKm ? b : a;
  const endsClause = sameEnds ? "Same start and finish." : "Different start or finish.";

  let decision: string;
  if (shorter.nearest) {
    const n = shorter.nearest;
    decision = `The shorter ride passes ${rounded(n.distanceM)} m from a ${n.ftr_type} recorded on the USGS ${n.topo_name} ${n.topo_date} map.`;
    if (longer.nearest) {
      decision += ` The longer ride passes ${rounded(longer.nearest.distanceM)} m from a ${longer.nearest.ftr_type} on the same sheet series.`;
    }
  } else if (longer.nearest) {
    const n = longer.nearest;
    decision = `The longer ride passes ${rounded(n.distanceM)} m from a ${n.ftr_type} recorded on the USGS ${n.topo_name} ${n.topo_date} map. The shorter ride has no tier-1 record within 50 m.`;
  } else {
    decision = "Neither ride passes a recorded shaft within 50 m of the USGS dataset.";
  }

  const support = `${a.name}: ${sideCount(a)} within 50 m. ${b.name}: ${sideCount(b)} within 50 m.`;
  return { headline: `${endsClause} ${decision}`, support };
}
