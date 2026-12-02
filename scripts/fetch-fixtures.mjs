// Fetches REAL USGS data and saves raw JSON fixtures + .meta.json sidecars.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(here, "..", "fixtures");
fs.mkdirSync(outDir, { recursive: true });

const BBOX = "-105.56,39.76,-105.45,39.84";
const MINES = "https://energy.usgs.gov/arcgis/rest/services/Hosted/USMin_Symbols/FeatureServer/0/query";
const TRAILS = "https://carto.nationalmap.gov/arcgis/rest/services/transportation/MapServer/37/query";

async function getJson(url) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } catch (e) {
      if (attempt === 2) throw e;
      await new Promise((res) => setTimeout(res, 1000 * (attempt + 1)));
    }
  }
}

async function fetchAll(base, params) {
  const features = [];
  let offset = 0;
  for (;;) {
    const q = new URLSearchParams({ ...params, resultOffset: String(offset), f: "json" });
    const url = `${base}?${q}`;
    const json = await getJson(url);
    if (json.error) throw new Error(JSON.stringify(json.error));
    features.push(...json.features);
    if (!json.exceededTransferLimit || json.features.length === 0) break;
    offset += json.features.length;
  }
  return features;
}

const mineParams = {
  where: "1=1",
  geometry: BBOX,
  geometryType: "esriGeometryEnvelope",
  inSR: "4326",
  outSR: "4326",
  outFields: "objectid,ftr_type,ftr_name,topo_name,topo_date,topo_scale,gda_id,scanid,state,county",
  returnGeometry: "true",
  resultRecordCount: "2000",
};
const trailParams = {
  where: "1=1",
  geometry: BBOX,
  geometryType: "esriGeometryEnvelope",
  inSR: "4326",
  outSR: "4326",
  outFields: "*",
  returnGeometry: "true",
  resultRecordCount: "2000",
};

const captured = new Date().toISOString();
const mines = await fetchAll(MINES, mineParams);
fs.writeFileSync(path.join(outDir, "mines_centralcity_bbox.json"), JSON.stringify({ features: mines }, null, 1));
fs.writeFileSync(
  path.join(outDir, "mines_centralcity_bbox.meta.json"),
  JSON.stringify(
    {
      source: "USGS USMin_Symbols FeatureServer/0",
      query_url_base: MINES,
      params: mineParams,
      bbox: BBOX,
      captured_utc: captured,
      feature_count: mines.length,
      note: "paginated resultOffset, all pages merged",
    },
    null,
    2,
  ),
);

const trails = await fetchAll(TRAILS, trailParams);
fs.writeFileSync(path.join(outDir, "trails_centralcity_bbox.json"), JSON.stringify({ features: trails }, null, 1));
fs.writeFileSync(
  path.join(outDir, "trails_centralcity_bbox.meta.json"),
  JSON.stringify(
    {
      source: "USGS National Map transportation MapServer/37 (Trails)",
      query_url_base: TRAILS,
      params: trailParams,
      bbox: BBOX,
      captured_utc: captured,
      feature_count: trails.length,
      note: "paginated resultOffset, all pages merged",
    },
    null,
    2,
  ),
);

console.log("mines", mines.length, "trails", trails.length);
