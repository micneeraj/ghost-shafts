import * as turf from "@turf/turf";
import type { TrackSegment } from "./types";

/** Distance in metres from a [lon, lat] point to one segment. Never spans gaps. */
export function pointToSegmentMeters(point: [number, number], seg: TrackSegment): number {
  if (seg.coords.length < 2) return Number.POSITIVE_INFINITY;
  const line = turf.lineString(seg.coords);
  return turf.pointToLineDistance(turf.point(point), line, { units: "meters" });
}

/** Minimum distance from a point to any of the given segments, in metres. */
export function pointToSegmentsMeters(point: [number, number], segments: TrackSegment[]): number {
  let best = Number.POSITIVE_INFINITY;
  for (const s of segments) {
    const d = pointToSegmentMeters(point, s);
    if (d < best) best = d;
  }
  return best;
}

/** Geodesic length of one segment in metres (never includes gaps between segments). */
export function segmentLengthMeters(seg: TrackSegment): number {
  if (seg.coords.length < 2) return 0;
  return turf.length(turf.lineString(seg.coords), { units: "meters" });
}

export function routeLengthMeters(segments: TrackSegment[]): number {
  return segments.reduce((sum, s) => sum + segmentLengthMeters(s), 0);
}

/** Bounding box [minLon, minLat, maxLon, maxLat] of segments, padded by `padM` metres. */
export function paddedBBox(segments: TrackSegment[], padM: number): [number, number, number, number] {
  let minLon = Infinity,
    minLat = Infinity,
    maxLon = -Infinity,
    maxLat = -Infinity;
  for (const s of segments) {
    for (const [lon, lat] of s.coords) {
      if (lon < minLon) minLon = lon;
      if (lon > maxLon) maxLon = lon;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
  }
  const midLat = (minLat + maxLat) / 2;
  const dLat = padM / 110_540;
  const dLon = padM / (111_320 * Math.cos((midLat * Math.PI) / 180));
  return [minLon - dLon, minLat - dLat, maxLon + dLon, maxLat + dLat];
}

/** Haversine distance between two [lon, lat] points in metres. */
export function pointDistanceMeters(a: [number, number], b: [number, number]): number {
  return turf.distance(turf.point(a), turf.point(b), { units: "meters" });
}
