/**
 * Pure equirectangular projection for the static SVG fallback map.
 * Tangent at the origin latitude; x scaled by cos(lat0); y grows downward (SVG).
 * No React, no DOM: safe for SSR and property tests.
 */

export interface Planar {
  /** Metres east of the origin. */
  x: number;
  /** Metres north of the origin, negated so that larger y is further south (SVG). */
  y: number;
}

export interface Origin {
  lon: number;
  lat: number;
}

/** Mean Earth radius in metres (IUGG). */
const R = 6_371_008.8;

const rad = (deg: number): number => (deg * Math.PI) / 180;
const deg = (radVal: number): number => (radVal * 180) / Math.PI;

/** Project a lon/lat pair to planar metres around the origin. */
export function project(lon: number, lat: number, origin: Origin): Planar {
  return {
    x: R * rad(lon - origin.lon) * Math.cos(rad(origin.lat)),
    y: -R * rad(lat - origin.lat),
  };
}

/** Inverse of `project` (round-trips within 1e-6 degrees). */
export function unproject(p: Planar, origin: Origin): [number, number] {
  const lon = origin.lon + deg(p.x / (R * Math.cos(rad(origin.lat))));
  const lat = origin.lat - deg(p.y / R);
  return [lon, lat];
}

export interface BBoxPlanar {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface Fit {
  /** One uniform scale for both axes (metres -> viewBox units). */
  scale: number;
  /** ViewBox offset of the bbox minimum corner. */
  ox: number;
  oy: number;
}

export interface ViewBox {
  w: number;
  h: number;
  pad?: number;
}

/** Uniform fit of a planar bbox into a viewBox, centered, with padding. */
export function fitTransform(bbox: BBoxPlanar, viewBox: ViewBox): Fit {
  const pad = viewBox.pad ?? 40;
  const bw = Math.max(bbox.maxX - bbox.minX, 1e-9);
  const bh = Math.max(bbox.maxY - bbox.minY, 1e-9);
  const scale = Math.min((viewBox.w - 2 * pad) / bw, (viewBox.h - 2 * pad) / bh);
  const ox = pad + ((viewBox.w - 2 * pad) - bw * scale) / 2;
  const oy = pad + ((viewBox.h - 2 * pad) - bh * scale) / 2;
  return { scale, ox, oy };
}

const SCALE_CANDIDATES_M = [10, 25, 50, 100, 200, 500, 1000, 2000, 5000, 10000];

/**
 * Pick a "nice" scale-bar length so the drawn bar lands between ~60 and ~140 px.
 * Falls back to the candidate whose pixel length is closest to the target.
 */
export function niceScaleBarM(pxPerMetre: number, targetPx = 100): number {
  let best = SCALE_CANDIDATES_M[0];
  let bestScore = Number.POSITIVE_INFINITY;
  for (const m of SCALE_CANDIDATES_M) {
    const px = m * pxPerMetre;
    if (px >= 60 && px <= 140) {
      const score = Math.abs(px - targetPx);
      if (score < bestScore) {
        bestScore = score;
        best = m;
      }
    }
  }
  if (bestScore === Number.POSITIVE_INFINITY) {
    for (const m of SCALE_CANDIDATES_M) {
      const score = Math.abs(m * pxPerMetre - targetPx);
      if (score < bestScore) {
        bestScore = score;
        best = m;
      }
    }
  }
  return best;
}
