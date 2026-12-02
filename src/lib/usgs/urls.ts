/** Client-safe URL helpers (no server imports). */
export const MINE_RECORD_HTML = (objectid: number) =>
  `https://energy.usgs.gov/arcgis/rest/services/Hosted/USMin_Symbols/FeatureServer/0/query?where=objectid%3D${objectid}&outFields=*&f=html`;
