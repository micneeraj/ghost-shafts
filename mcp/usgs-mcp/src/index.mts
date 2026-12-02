// USGS MCP server (stdio). Tools query the live USGS services and reuse the Ghost Shafts engine.
// Run: npx tsx mcp/usgs-mcp/src/index.mts
import fs from "node:fs";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import {
  matchRoute,
  paddedBBox,
  parseGpx,
  routeLengthMeters,
  summarizeRoute,
  type MatchedFeature,
  type MineFeature,
  type Trail,
} from "../../../src/lib/engine/index";
import { toMineFeature, toTrail } from "../../../src/lib/usgs/mapping";
import { MINE_RECORD_HTML } from "../../../src/lib/usgs/urls";

const MINES_URL = "https://energy.usgs.gov/arcgis/rest/services/Hosted/USMin_Symbols/FeatureServer/0/query";
const TRAILS_URL = (layer: number) =>
  `https://carto.nationalmap.gov/arcgis/rest/services/transportation/MapServer/${layer}/query`;
const MAX_SPAN_DEG = 1;

type Bbox = [number, number, number, number];
const bboxSchema = z
  .tuple([z.number(), z.number(), z.number(), z.number()])
  .describe("[minLon, minLat, maxLon, maxLat] in WGS84 degrees. Span must be at most 1 degree each way.");

function checkBbox(b: Bbox): void {
  const [minX, minY, maxX, maxY] = b;
  if (!(minX < maxX && minY < maxY)) throw new Error("bbox must be [minLon, minLat, maxLon, maxLat] with min < max");
  if (maxX - minX > MAX_SPAN_DEG || maxY - minY > MAX_SPAN_DEG)
    throw new Error("bbox span must be at most 1 degree each way");
}

/** GET + JSON with 15 s timeout and 2 retries, mirroring the web app's USGS client. */
type Json = Record<string, unknown>;

async function getJson(url: string): Promise<Json> {
  let last: unknown;
  for (let attempt = 0; attempt <= 2; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 800 * 2 ** (attempt - 1)));
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = (await res.json()) as Json;
      if (body.error) throw new Error("USGS error: " + JSON.stringify(body.error));
      return body;
    } catch (e) {
      last = e;
    }
  }
  throw new Error(`USGS service didn't respond, retry. (${last instanceof Error ? last.message : "unknown"})`);
}

type Raw = Parameters<typeof toMineFeature>[0];

async function queryAll(base: string, params: Record<string, string>): Promise<Raw[]> {
  const out: Raw[] = [];
  let offset = 0;
  for (let page = 0; page < 50; page++) {
    const q = new URLSearchParams({ ...params, resultOffset: String(offset), f: "json" });
    const json = await getJson(`${base}?${q}`);
    const features = json.features as Raw[];
    out.push(...features);
    if (!json.exceededTransferLimit || features.length === 0) return out;
    offset += features.length;
  }
  throw new Error("too many pages from USGS");
}

async function fetchMines(b: Bbox): Promise<MineFeature[]> {
  checkBbox(b);
  const raw = await queryAll(MINES_URL, {
    where: "1=1",
    geometry: b.join(","),
    geometryType: "esriGeometryEnvelope",
    inSR: "4326",
    outSR: "4326",
    outFields: "objectid,ftr_type,ftr_name,topo_name,topo_date,topo_scale,gda_id,scanid,state,county",
    returnGeometry: "true",
    resultRecordCount: "2000",
  });
  return raw.map((r) => toMineFeature(r)).filter((f): f is MineFeature => f !== null);
}

async function fetchTrails(b: Bbox, layer: number): Promise<Trail[]> {
  checkBbox(b);
  const raw = await queryAll(TRAILS_URL(layer), {
    where: "1=1",
    geometry: b.join(","),
    geometryType: "esriGeometryEnvelope",
    inSR: "4326",
    outSR: "4326",
    outFields: "name,lengthmiles,hikerpedestrian,bicycle,motorcycle,permanentidentifier,objectid",
    returnGeometry: "true",
    resultRecordCount: "2000",
  });
  return raw.map((r) => toTrail(r as unknown as Parameters<typeof toTrail>[0])).filter((t): t is Trail => t !== null);
}

const text = (obj: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(obj, null, 2) }] });

const server = new McpServer({ name: "usgs-mcp", version: "0.1.0" });

server.registerTool(
  "query_mines",
  {
    title: "Query USGS mine features",
    description:
      "Lists USGS Mine Symbols records (historical topo map points) inside a bbox. Returns counts by type and the first `limit` records with source-record links.",
    inputSchema: { bbox: bboxSchema, limit: z.number().int().min(1).max(5000).default(200) },
  },
  async ({ bbox, limit }) => {
    const feats = await fetchMines(bbox as Bbox);
    const byType: Record<string, number> = {};
    for (const f of feats) byType[f.ftr_type] = (byType[f.ftr_type] ?? 0) + 1;
    return text({
      count: feats.length,
      byType,
      features: feats.slice(0, limit).map((f) => ({ ...f, sourceRecord: MINE_RECORD_HTML(f.objectid) })),
    });
  },
);

server.registerTool(
  "query_trails",
  {
    title: "Query USGS trails or 4WD roads",
    description:
      "Lists trail paths from National Map transportation layer 37 (Trails) or 35 (4WD roads) inside a bbox.",
    inputSchema: { bbox: bboxSchema, layer: z.union([z.literal(37), z.literal(35)]).default(37) },
  },
  async ({ bbox, layer }) => {
    const trails = await fetchTrails(bbox as Bbox, layer);
    const names = [...new Set(trails.map((t) => t.name))].sort();
    return text({ layer, pathCount: trails.length, distinctNames: names.length, names });
  },
);

server.registerTool(
  "get_source_record",
  {
    title: "Get a USGS mine record",
    description:
      "Fetches one USGS Mine Symbols record by objectid and returns its attributes and the HTML source-record link.",
    inputSchema: { objectid: z.number().int().positive() },
  },
  async ({ objectid }) => {
    const json = await getJson(`${MINES_URL}?where=objectid%3D${objectid}&outFields=*&f=json`);
    const feat = (json.features as { attributes: Json }[] | undefined)?.[0];
    return text({
      objectid,
      found: Boolean(feat),
      attributes: feat?.attributes ?? null,
      sourceRecord: MINE_RECORD_HTML(objectid),
    });
  },
);

server.registerTool(
  "match_route",
  {
    title: "Match a GPX route to USGS mine features",
    description:
      "Reads a local GPX file, queries USGS mine features around it, and lists every recorded point within radiusM of any track segment. Segments are measured separately (no connectors).",
    inputSchema: {
      gpxPath: z.string().describe("Path to a .gpx file on this machine."),
      radiusM: z.number().min(1).max(500).default(50),
    },
  },
  async ({ gpxPath, radiusM }) => {
    const routes = parseGpx(fs.readFileSync(gpxPath, "utf8"));
    const out = [];
    for (const r of routes) {
      const bb = paddedBBox(r.segments, 60) as Bbox;
      const mines = await fetchMines(bb);
      const matches: MatchedFeature[] = matchRoute(r, mines, radiusM);
      const summary = summarizeRoute(r, matches);
      out.push({
        route: r.name,
        segments: r.segments.length,
        lengthKm: +(routeLengthMeters(r.segments) / 1000).toFixed(3),
        radiusM,
        summary: radiusM === 50 ? summary.text : `${matches.length} recorded features within ${radiusM} m.`,
        features: matches.map((m) => ({
          objectid: m.objectid,
          ftr_type: m.ftr_type,
          tier: m.tier,
          distanceM: m.distanceM,
          topo_name: m.topo_name,
          topo_date: m.topo_date,
          topo_scale: m.topo_scale,
          gda_id: m.gda_id,
          sourceRecord: MINE_RECORD_HTML(m.objectid),
          sentence: `The USGS ${m.topo_name} ${m.topo_date} map records a ${m.ftr_type} ${Math.round(m.distanceM)} m from this route. Its condition today is unknown.`,
        })),
      });
    }
    return text(out);
  },
);

server.registerTool(
  "scan_area",
  {
    title: "Scan every official trail in an area",
    description:
      "For each distinct trail name in a bbox (layer 37), counts recorded mine features within 50 m of that trail's paths. Returns the denominator and the per-trail counts.",
    inputSchema: { bbox: bboxSchema },
  },
  async ({ bbox }) => {
    const b = bbox as Bbox;
    const [trails, mines] = await Promise.all([fetchTrails(b, 37), fetchMines(b)]);
    const byName = new Map<string, Trail["segments"]>();
    for (const t of trails) byName.set(t.name, [...(byName.get(t.name) ?? []), ...t.segments]);
    const rows = [...byName.entries()].map(([name, segments]) => {
      const m = matchRoute({ segments }, mines);
      return { name, features: m.length };
    });
    rows.sort((a, b2) => b2.features - a.features || a.name.localeCompare(b2.name));
    return text({
      distinctTrailNames: byName.size,
      trailsWithFeatureWithin50m: rows.filter((r) => r.features > 0).length,
      rows,
    });
  },
);

await server.connect(new StdioServerTransport());
