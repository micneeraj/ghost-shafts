// Starts the USGS MCP server over stdio, calls its tools, checks the Central City acceptance numbers,
// and writes docs/kiro-mcp-check.md.
import fs from "node:fs";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const root = path.join(import.meta.dirname, "..");
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [path.join(root, "node_modules/tsx/dist/cli.mjs"), path.join(root, "mcp/usgs-mcp/src/index.mts")],
  cwd: root,
});
const client = new Client({ name: "ghost-shafts-verify", version: "0.1.0" });
await client.connect(transport);

const tools = (await client.listTools()).tools.map((t) => t.name);
type Content = { content: { type: string; text: string }[]; isError?: boolean };
interface Feat {
  objectid: number;
  ftr_type: string;
  topo_name: string;
  topo_date: number;
  distanceM: number;
}
interface RouteOut {
  route: string;
  lengthKm: number;
  features: Feat[];
}
interface AreaOut {
  distinctTrailNames: number;
  trailsWithFeatureWithin50m: number;
  rows: { name: string; features: number }[];
}
interface RecOut {
  found: boolean;
  attributes: { ftr_type?: string } | null;
}
interface MinesOut {
  count: number;
}
interface TrailsOut {
  distinctNames: number;
}

const call = async <T,>(name: string, args: Record<string, unknown>): Promise<T> => {
  const res = (await client.callTool({ name, arguments: args })) as Content;
  if (res.isError) throw new Error(`${name} failed: ${res.content?.[0]?.text}`);
  return JSON.parse(res.content[0].text) as T;
};

const BBOX = [-105.56, 39.76, -105.45, 39.84];
const checks: { name: string; expected: string; actual: string; pass: boolean }[] = [];
const check = (name: string, expected: string, actual: string, pass: boolean) =>
  checks.push({ name, expected, actual, pass });

const routeA = path.join(root, "demo-data/route_A_fast_money.gpx");
const routeB = path.join(root, "demo-data/route_B_easy_money.gpx");

const a = (await call<RouteOut[]>("match_route", { gpxPath: routeA }))[0];
const shaft = a.features.find((f) => f.objectid === 202224);
check("Route A feature count", "1", String(a.features.length), a.features.length === 1);
check(
  "Route A objectid 202224 present",
  "Mine Shaft, Central City 1972",
  shaft ? `${shaft.ftr_type}, ${shaft.topo_name} ${shaft.topo_date}` : "missing",
  Boolean(shaft && shaft.ftr_type === "Mine Shaft" && shaft.topo_name === "Central City" && shaft.topo_date === 1972),
);
check(
  "Route A distance to 202224",
  "4 m (±1)",
  shaft ? `${shaft.distanceM} m` : "n/a",
  Boolean(shaft && Math.abs(Math.round(shaft.distanceM) - 4) <= 1),
);
check("Route A length", "≈1.85 km", `${a.lengthKm} km`, Math.abs(a.lengthKm - 1.85) < 0.01);

const b = (await call<RouteOut[]>("match_route", { gpxPath: routeB }))[0];
check("Route B feature count", "0", String(b.features.length), b.features.length === 0);
check("Route B length", "≈2.96 km", `${b.lengthKm} km`, Math.abs(b.lengthKm - 2.96) < 0.01);

const area = await call<AreaOut>("scan_area", { bbox: BBOX });
check("Area: distinct trail names", "14", String(area.distinctTrailNames), area.distinctTrailNames === 14);
check(
  "Area: names with a feature within 50 m",
  "13",
  String(area.trailsWithFeatureWithin50m),
  area.trailsWithFeatureWithin50m === 13,
);
const easy = area.rows.find((r) => r.name === "Easy Money Trail");
check("Area: Easy Money Trail", "0", String(easy?.features), easy?.features === 0);

const rec = await call<RecOut>("get_source_record", { objectid: 202224 });
check(
  "Source record 202224",
  "found, Mine Shaft",
  rec.found ? String(rec.attributes?.ftr_type) : "not found",
  Boolean(rec.found && rec.attributes?.ftr_type === "Mine Shaft"),
);

const mines = await call<MinesOut>("query_mines", { bbox: BBOX, limit: 1 });
check("Mines in bbox (live)", "1618 (fixture)", String(mines.count), mines.count === 1618);
const trails37 = await call<TrailsOut>("query_trails", { bbox: BBOX, layer: 37 });
check("Trail names in bbox (layer 37, live)", "14", String(trails37.distinctNames), trails37.distinctNames === 14);

const allPass = checks.every((c) => c.pass);
const date = new Date().toISOString();
const md = `# Kiro MCP check: USGS MCP server

Run: ${date}
Server: \`mcp/usgs-mcp/src/index.mts\`, started over stdio by \`scripts/mcp-verify.ts\` with the MCP SDK client (the same protocol a Kiro MCP config uses, see \`.kiro/settings/mcp.json\`).
Tools exposed: ${tools.map((t) => "\`" + t + "\`").join(", ")}.

Result: **${allPass ? "all checks pass" : "some checks FAILED"}** (${checks.filter((c) => c.pass).length}/${checks.length})

| Check | Expected | Actual | Result |
| --- | --- | --- | --- |
${checks.map((c) => `| ${c.name} | ${c.expected} | ${c.actual} | ${c.pass ? "pass" : "FAIL"} |`).join("\n")}

Notes:
- Mine and trail numbers come from the live USGS services through the MCP server, not from the fixtures. The fixture counts are 1,618 mines and 14 trail names.
- Acceptance values are the ones in the project spec. They were not edited to match results.
`;
fs.mkdirSync(path.join(root, "docs"), { recursive: true });
fs.writeFileSync(path.join(root, "docs/kiro-mcp-check.md"), md);
console.log(md);
await client.close();
process.exit(allPass ? 0 : 1);
