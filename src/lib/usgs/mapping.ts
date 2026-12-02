import type { MineFeature, TrackSegment, Trail } from "@/lib/engine/types";

/** Raw ArcGIS mine feature (outSR=4326) -> engine MineFeature. */
export function toMineFeature(raw: {
  attributes: Record<string, unknown>;
  geometry?: { x: number; y: number };
}): MineFeature | null {
  const a = raw.attributes;
  const g = raw.geometry;
  if (!g || !Number.isFinite(g.x) || !Number.isFinite(g.y)) return null;
  return {
    objectid: Number(a.objectid),
    ftr_type: String(a.ftr_type ?? "Unknown"),
    ftr_name: a.ftr_name == null || String(a.ftr_name).trim() === "" ? null : String(a.ftr_name).trim(),
    topo_name: String(a.topo_name ?? ""),
    topo_date: Number(a.topo_date),
    topo_scale: String(a.topo_scale ?? ""),
    gda_id: a.gda_id == null ? null : Number(a.gda_id),
    scanid: a.scanid == null ? null : Number(a.scanid),
    state: a.state == null ? null : String(a.state),
    county: a.county == null ? null : String(a.county),
    lon: g.x,
    lat: g.y,
  };
}

/** Raw ArcGIS trail feature (polyline paths) -> Trail with separate path parts. */
export function toTrail(raw: {
  attributes: Record<string, unknown>;
  geometry?: { paths?: number[][][] };
}): Trail | null {
  const name = raw.attributes.name;
  const paths = raw.geometry?.paths;
  if (typeof name !== "string" || !paths) return null;
  const segments: TrackSegment[] = paths
    .filter((p) => p.length >= 2)
    .map((p) => ({ trackName: name, coords: p.map(([x, y]) => [x, y] as [number, number]) }));
  return { name, segments };
}
