/** Inspectable-evidence overlay shared by the GL map and the SVG fallback. */
export interface Evidence {
  /** The recorded feature point, [lon, lat]. */
  point: [number, number];
  /** The nearest point on the route, [lon, lat]. */
  target: [number, number];
  /** Distance label for the drawn line, e.g. "4 m". */
  label: string;
}

/** Amber used for shaft markers and evidence lines. */
export const EVIDENCE_HEX = "#f5b841";
