import type { MatchedFeature } from "./types";

/** The only sanctioned sentence for a flagged feature. Never "open", "dangerous", "exists today" or "verified". */
export function traceSentence(m: Pick<MatchedFeature, "topo_name" | "topo_date" | "ftr_type" | "distanceM">): string {
  return `The USGS ${m.topo_name} ${m.topo_date} map records a ${m.ftr_type} ${Math.round(m.distanceM)} m from this route. Its condition today is unknown.`;
}

export const METHOD_RULE =
  "Only recorded map points within 50 m of the route are listed. Distance is measured to the recorded map point.";
