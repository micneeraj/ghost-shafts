// Rebuilds the Central City demo routes from the recorded USGS trail fixture.
// Usage: npx tsx scripts/build-demo-routes.ts
import fs from "node:fs";
import path from "node:path";
import * as turf from "@turf/turf";
import { toTrail } from "../src/lib/usgs/mapping";
import { routeLengthMeters } from "../src/lib/engine/geo";
import type { TrackSegment } from "../src/lib/engine/types";

const root = path.join(import.meta.dirname, "..");
const trailsJson = JSON.parse(fs.readFileSync(path.join(root, "fixtures/trails_centralcity_bbox.json"), "utf8"));
const trails = trailsJson.features.map(toTrail).filter(Boolean) as { name: string; segments: TrackSegment[] }[];

interface Edge {
  a: number;
  b: number;
  name: string;
  coords: [number, number][];
  len: number;
}
const nodes: [number, number][] = [];
const edges: Edge[] = [];

function nodeFor(p: [number, number]): number {
  for (let i = 0; i < nodes.length; i++) {
    if (turf.distance(turf.point(nodes[i]), turf.point(p), { units: "meters" }) <= 1) return i;
  }
  nodes.push(p);
  return nodes.length - 1;
}

for (const t of trails) {
  for (const s of t.segments) {
    const a = nodeFor(s.coords[0]);
    const b = nodeFor(s.coords[s.coords.length - 1]);
    edges.push({ a, b, name: t.name, coords: s.coords, len: routeLengthMeters([s]) });
  }
}

function nearestNode(lon: number, lat: number, allowed: Set<string>): number {
  let best = -1,
    bestD = Infinity;
  edges.forEach((e) => {
    if (!allowed.has(e.name)) return;
    for (const n of [e.a, e.b]) {
      const d = turf.distance(turf.point(nodes[n]), turf.point([lon, lat]), { units: "meters" });
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
  });
  if (bestD > 5) throw new Error(`No node within 5 m of ${lat},${lon} (closest ${bestD.toFixed(1)} m)`);
  return best;
}

function shortest(allowed: Set<string>, startLL: [number, number], finishLL: [number, number]) {
  const s = nearestNode(startLL[0], startLL[1], allowed);
  const f = nearestNode(finishLL[0], finishLL[1], allowed);
  const dist = new Map<number, number>([[s, 0]]);
  const prev = new Map<number, { node: number; edge: Edge; forward: boolean }>();
  const done = new Set<number>();
  for (;;) {
    let u = -1,
      du = Infinity;
    for (const [n, d] of dist)
      if (!done.has(n) && d < du) {
        du = d;
        u = n;
      }
    if (u < 0) break;
    if (u === f) break;
    done.add(u);
    for (const e of edges) {
      if (!allowed.has(e.name)) continue;
      let v = -1,
        fwd = false;
      if (e.a === u) {
        v = e.b;
        fwd = true;
      } else if (e.b === u) {
        v = e.a;
        fwd = false;
      } else continue;
      const nd = du + e.len;
      if (nd < (dist.get(v) ?? Infinity)) {
        dist.set(v, nd);
        prev.set(v, { node: u, edge: e, forward: fwd });
      }
    }
  }
  if (!dist.has(f)) throw new Error("No path found");
  // Walk back and build ordered coords.
  const chain: { edge: Edge; forward: boolean }[] = [];
  let cur = f;
  while (cur !== s) {
    const p = prev.get(cur)!;
    chain.push({ edge: p.edge, forward: p.forward });
    cur = p.node;
  }
  chain.reverse();
  const coords: [number, number][] = [];
  for (const { edge, forward } of chain) {
    const c = forward ? edge.coords : [...edge.coords].reverse();
    coords.push(...(coords.length ? c.slice(1) : c));
  }
  return { coords, length: routeLengthMeters([{ coords }]), start: coords[0], finish: coords[coords.length - 1] };
}

const START: [number, number] = [-105.514773, 39.813243];
const FINISH: [number, number] = [-105.505851, 39.812133];

const routes = [
  {
    file: "route_A_fast_money.gpx",
    name: "Route A - via Fast Money + Hard Money (Central City CO)",
    allowed: new Set(["Fast Money Trail", "Hard Money Trail"]),
  },
  {
    file: "route_B_easy_money.gpx",
    name: "Route B - via Easy Money (Central City CO)",
    allowed: new Set(["Easy Money Trail"]),
  },
];

const outDir = path.join(root, "demo-data", "rebuilt");
fs.mkdirSync(outDir, { recursive: true });
const report: Record<string, unknown> = {};
for (const r of routes) {
  const res = shortest(r.allowed, START, FINISH);
  const trkpts = res.coords.map(([lon, lat]) => `<trkpt lat="${lat.toFixed(6)}" lon="${lon.toFixed(6)}"/>`).join("\n");
  const gpx = `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Ghost Shafts demo builder" xmlns="http://www.topografix.com/GPX/1/1">\n<trk><name>${r.name}</name><trkseg>\n${trkpts}\n</trkseg></trk>\n</gpx>\n`;
  fs.writeFileSync(path.join(outDir, r.file), gpx);
  report[r.file] = {
    length_km: +(res.length / 1000).toFixed(3),
    points: res.coords.length,
    start: res.start,
    finish: res.finish,
  };
}
fs.writeFileSync(path.join(outDir, "rebuild-report.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
