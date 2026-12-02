/** A single continuous GPS track segment. Lon/lat pairs in WGS84. */
export interface TrackSegment {
  /** Parent <trk> name (if present). */
  trackName?: string;
  /** Coordinates as [lon, lat]. */
  coords: [number, number][];
}

export interface Route {
  id: string;
  name: string;
  /** Each segment is kept separate: never connect the end of one to the start of the next. */
  segments: TrackSegment[];
}

/** A USGS mine symbol record (the fields we keep from the FeatureServer). */
export interface MineFeature {
  objectid: number;
  ftr_type: string;
  ftr_name: string | null;
  topo_name: string;
  topo_date: number;
  topo_scale: string;
  gda_id: number | null;
  scanid: number | null;
  state: string | null;
  county: string | null;
  lon: number;
  lat: number;
}

export type Tier = 1 | 2 | 3 | 4;
export type DistanceBand = "under10" | "10to25" | "25to50";

export interface MatchedFeature extends MineFeature {
  /** Distance in metres from the feature's recorded map point to the nearest route segment. */
  distanceM: number;
  tier: Tier;
  band: DistanceBand;
}

/** Anything with segments; id and name are optional so ad-hoc groupings (e.g. trails) can use it. */
export interface RouteLike {
  id?: string;
  name?: string;
  segments: TrackSegment[];
}

export interface Trail {
  name: string;
  /** Each official path part, kept separate. */
  segments: TrackSegment[];
}
