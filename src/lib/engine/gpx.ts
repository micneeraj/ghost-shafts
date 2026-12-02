import { XMLParser } from "fast-xml-parser";
import type { Route, TrackSegment } from "./types";

type Node = Record<string, unknown>;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
  isArray: (name) => name === "trk" || name === "trkseg" || name === "trkpt",
});

/**
 * Parses a GPX document into Routes. Multiple <trk> and <trkseg> are preserved
 * as separate TrackSegments; no connector is ever created between them.
 * Throws a readable Error for invalid input.
 */
export function parseGpx(xml: string, fallbackName = "Route"): Route[] {
  let doc: Node;
  try {
    doc = parser.parse(xml) as Node;
  } catch {
    throw new Error("This file is not valid XML.");
  }
  const gpx = doc.gpx as Node | undefined;
  if (!gpx) throw new Error("This file is not a GPX document (no <gpx> root).");

  const tracks = (gpx.trk as Node[] | undefined) ?? [];
  if (tracks.length === 0) throw new Error("The GPX file has no <trk> track.");

  const routes: Route[] = [];
  tracks.forEach((trk, ti) => {
    const trackName = typeof trk.name === "string" ? trk.name.trim() : undefined;
    const segs = (trk.trkseg as Node[] | undefined) ?? [];
    const segments: TrackSegment[] = [];
    for (const seg of segs) {
      const pts = (seg.trkpt as Node[] | undefined) ?? [];
      const coords: [number, number][] = [];
      for (const p of pts) {
        const lat = Number(p["@_lat"]);
        const lon = Number(p["@_lon"]);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
          throw new Error("A GPX point is missing a valid lat/lon.");
        }
        if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
          throw new Error("A GPX point has coordinates out of range.");
        }
        coords.push([lon, lat]);
      }
      if (coords.length >= 2) segments.push({ trackName, coords });
    }
    if (segments.length === 0) return;
    const name = trackName || (tracks.length > 1 ? `${fallbackName} ${ti + 1}` : fallbackName);
    routes.push({ id: `r${ti + 1}`, name, segments });
  });

  if (routes.length === 0) throw new Error("The GPX file has no track points.");
  return routes;
}
