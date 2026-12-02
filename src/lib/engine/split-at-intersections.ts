import * as turf from "@turf/turf";
import { paddedBBox, pointDistanceMeters, pointToSegmentMeters, segmentLengthMeters } from "./geo";
import type { Trail, TrackSegment } from "./types";

/** Distance (metres) within which intersection points are snapped together. Same value as the graph snap. */
export const SPLIT_SNAP_M = 1;
/** Bbox padding (metres) used to pre-filter path pairs before the exact intersection test. */
const PAIR_PAD_M = 10;

/**
 * True line crossings between distinct paths, snapped and deduped within SPLIT_SNAP_M.
 * Only points that turf reports as lineIntersect results are returned: nothing is invented.
 * A candidate within 1 m of an endpoint of one of its paths snaps to that endpoint.
 */
export function findIntersections(paths: TrackSegment[]): [number, number][] {
  const boxes = paths.map((p) => paddedBBox([p], PAIR_PAD_M));
  const accepted: [number, number][] = [];
  const accept = (cand: [number, number]) => {
    for (const p of accepted) if (pointDistanceMeters(p, cand) <= SPLIT_SNAP_M) return;
    accepted.push(cand);
  };
  for (let i = 0; i < paths.length; i++) {
    for (let j = i + 1; j < paths.length; j++) {
      const [ax0, ay0, ax1, ay1] = boxes[i];
      const [bx0, by0, bx1, by1] = boxes[j];
      if (ax1 < bx0 || bx1 < ax0 || ay1 < by0 || by1 < ay0) continue;
      const a = paths[i];
      const b = paths[j];
      const hits = turf.lineIntersect(turf.lineString(a.coords), turf.lineString(b.coords));
      for (const f of hits.features) {
        const g = f.geometry;
        if (!g || g.type !== "Point") continue;
        let pt: [number, number] = [g.coordinates[0], g.coordinates[1]];
        // Snap a near-endpoint crossing to the endpoint so the cut lands on an existing node.
        for (const p of [a, b]) {
          const first = p.coords[0];
          const last = p.coords[p.coords.length - 1];
          if (pointDistanceMeters(pt, first) <= SPLIT_SNAP_M) pt = first;
          else if (pointDistanceMeters(pt, last) <= SPLIT_SNAP_M) pt = last;
        }
        accept(pt);
      }
    }
  }
  return accepted;
}

interface Cut {
  /** Segment index the cut point projects onto. */
  seg: number;
  /** Parameter along that segment, clamped to [0, 1]. */
  t: number;
  /** Coordinate that becomes the boundary: an inserted point or an existing vertex. */
  coord: [number, number];
  /** True when `coord` is an existing vertex of the path (no coordinate is inserted). */
  atVertex: number | null;
}

/** Projects each accepted intersection onto `coords` and returns the sorted cut list. */
function cutsForPath(coords: [number, number][], accepted: [number, number][]): Cut[] {
  const seg: TrackSegment = { coords };
  const cuts: Cut[] = [];
  for (const p of accepted) {
    if (pointToSegmentMeters(p, seg) > SPLIT_SNAP_M) continue;
    let best = -1;
    let bestD = Number.POSITIVE_INFINITY;
    let bestT = 0;
    for (let k = 0; k + 1 < coords.length; k++) {
      const [x0, y0] = coords[k];
      const [x1, y1] = coords[k + 1];
      const dx = x1 - x0;
      const dy = y1 - y0;
      let t = 0;
      if (dx !== 0 || dy !== 0) {
        t = ((p[0] - x0) * dx + (p[1] - y0) * dy) / (dx * dx + dy * dy);
        t = Math.min(1, Math.max(0, t));
      }
      const q: [number, number] = [x0 + t * dx, y0 + t * dy];
      const d = pointDistanceMeters(p, q);
      if (d < bestD) {
        bestD = d;
        best = k;
        bestT = t;
      }
    }
    if (best < 0 || bestD > SPLIT_SNAP_M) continue;
    if (bestT <= 1e-6) cuts.push({ seg: best, t: 0, coord: coords[best], atVertex: best });
    else if (bestT >= 1 - 1e-6) cuts.push({ seg: best, t: 1, coord: coords[best + 1], atVertex: best + 1 });
    else cuts.push({ seg: best, t: bestT, coord: p, atVertex: null });
  }
  return dedupeCuts(cuts).sort((a, b) => a.seg - b.seg || a.t - b.t);
}

/** Removes cuts that share a boundary vertex or the same inserted coordinate within SPLIT_SNAP_M. */
function dedupeCuts(cuts: Cut[]): Cut[] {
  const out: Cut[] = [];
  for (const c of cuts) {
    const dup = out.some(
      (o) => o.atVertex !== null && c.atVertex !== null && o.atVertex === c.atVertex,
    ) || out.some((o) => pointDistanceMeters(o.coord, c.coord) <= SPLIT_SNAP_M);
    if (!dup) out.push(c);
  }
  return out;
}

/**
 * Splits one path at its cut positions. Each returned piece keeps the exact
 * boundary coordinate at both ends, so pieces of two crossing paths share the
 * intersection point and snap to the same graph node.
 */
export function splitPath(
  coords: [number, number][],
  accepted: [number, number][],
): [number, number][][] {
  if (coords.length < 2) return [coords];
  const cuts = cutsForPath(coords, accepted).filter((c) => c.atVertex !== 0 && c.atVertex !== coords.length - 1);
  if (cuts.length === 0) return [coords];

  // Augmented vertex walk: existing vertices plus inserted cut points, each
  // flagged when a new piece starts there.
  type Step = { coord: [number, number]; starts: boolean };
  const steps: Step[] = coords.map((c, i) => ({ coord: c, starts: i === 0 }));
  const insertsAfter = new Map<number, Cut[]>();
  for (const c of cuts) {
    if (c.atVertex !== null) steps[c.atVertex].starts = true;
    else {
      const list = insertsAfter.get(c.seg) ?? [];
      list.push(c);
      insertsAfter.set(c.seg, list);
    }
  }

  const pieces: [number, number][][] = [];
  let current: [number, number][] = [];
  const emit = (coord: [number, number], starts: boolean) => {
    // Boundary duplicates (a piece end re-emitted as the next piece start) are the exact
    // same coordinate; distinct nearby real vertices must never be dropped.
    const dup =
      current.length > 0 &&
      current[current.length - 1][0] === coord[0] &&
      current[current.length - 1][1] === coord[1];
    if (!dup) current.push(coord);
    if (starts && current.length > 1) {
      pieces.push(current);
      current = [coord];
    }
  };

  for (let i = 0; i < coords.length; i++) {
    emit(coords[i], steps[i].starts);
    for (const c of (insertsAfter.get(i) ?? []).sort((x, y) => x.t - y.t)) emit(c.coord, true);
  }
  if (current.length >= 2) pieces.push(current);  const real = pieces.filter((p) => p.length >= 2);
  return real.length ? real : [coords];
}

/**
 * Splits every trail path at true mid-segment intersections (turf lineIntersect,
 * accepted and deduped within 1 m) so crossings become shared boundary points.
 * Degenerate paths pass through unchanged. Total geometry is preserved: the
 * concatenation of the pieces of a path, minus the inserted cut coordinates,
 * equals the original coordinates.
 */
export function splitTrailsAtIntersections(trails: Trail[]): Trail[] {
  const paths: TrackSegment[] = [];
  const owner: { trail: number; seg: number }[] = [];
  trails.forEach((t, ti) =>
    t.segments.forEach((s, si) => {
      paths.push(s);
      owner.push({ trail: ti, seg: si });
    }),
  );
  const accepted = findIntersections(paths);
  if (accepted.length === 0) return trails;

  const out: Trail[] = trails.map((t) => ({ name: t.name, segments: [] }));
  paths.forEach((p, pi) => {
    const { trail, seg } = owner[pi];
    const source = trails[trail].segments[seg];
    for (const piece of splitPath(p.coords, accepted)) {
      if (piece.length < 2) continue;
      out[trail].segments.push({ trackName: source.trackName, coords: piece });
    }
  });
  for (let i = 0; i < out.length; i++) {
    if (out[i].segments.length === 0) out[i].segments = trails[i].segments;
  }
  return out;
}

/** Total length in metres of all pieces of all paths (helper for the length invariant). */
export function splitLengthMeters(segments: TrackSegment[]): number {
  return segments.reduce((sum, s) => sum + segmentLengthMeters(s), 0);
}