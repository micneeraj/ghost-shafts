import { pointDistanceMeters } from "./geo";
import type { Route } from "./types";

export const SAME_ENDS_RADIUS_M = 30;

export interface SameEndsResult {
  same: boolean;
  startGapM: number;
  finishGapM: number;
}

/** Both ends within 30 m. Accepts either direction of travel. */
export function sameStartFinish(a: Route, b: Route, radiusM = SAME_ENDS_RADIUS_M): SameEndsResult {
  const ends = (r: Route) => {
    const first = r.segments[0].coords[0];
    const lastSeg = r.segments[r.segments.length - 1].coords;
    return { start: first, finish: lastSeg[lastSeg.length - 1] };
  };
  const ea = ends(a),
    eb = ends(b);
  const fwdStart = pointDistanceMeters(ea.start, eb.start);
  const fwdFinish = pointDistanceMeters(ea.finish, eb.finish);
  const revStart = pointDistanceMeters(ea.start, eb.finish);
  const revFinish = pointDistanceMeters(ea.finish, eb.start);
  const fwd = Math.max(fwdStart, fwdFinish);
  const rev = Math.max(revStart, revFinish);
  if (fwd <= rev) return { same: fwd <= radiusM, startGapM: round(fwdStart), finishGapM: round(fwdFinish) };
  return { same: rev <= radiusM, startGapM: round(revStart), finishGapM: round(revFinish) };
}

const round = (n: number) => Math.round(n * 10) / 10;
