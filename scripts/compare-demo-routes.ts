// Compares the downloaded demo GPX files with the rebuilt ones (start/finish gap, length).
import fs from "node:fs";
import path from "node:path";
import { parseGpx } from "../src/lib/engine";
import { routeLengthMeters, pointDistanceMeters } from "../src/lib/engine/geo";

const root = path.join(import.meta.dirname, "..");
const pairs = [
  ["demo-data/route_A_fast_money.gpx", "demo-data/rebuilt/route_A_fast_money.gpx"],
  ["demo-data/route_B_easy_money.gpx", "demo-data/rebuilt/route_B_easy_money.gpx"],
];
const out: Record<string, unknown> = {};
for (const [dl, rb] of pairs) {
  const a = parseGpx(fs.readFileSync(path.join(root, dl), "utf8"))[0];
  const b = parseGpx(fs.readFileSync(path.join(root, rb), "utf8"))[0];
  const ac = a.segments.flatMap((s) => s.coords),
    bc = b.segments.flatMap((s) => s.coords);
  out[path.basename(dl)] = {
    downloaded_length_km: +(routeLengthMeters(a.segments) / 1000).toFixed(3),
    rebuilt_length_km: +(routeLengthMeters(b.segments) / 1000).toFixed(3),
    start_gap_m: +pointDistanceMeters(ac[0], bc[0]).toFixed(2),
    finish_gap_m: +pointDistanceMeters(ac[ac.length - 1], bc[bc.length - 1]).toFixed(2),
  };
}
const dest = path.join(root, "demo-data", "rebuilt", "comparison.json");
fs.writeFileSync(dest, JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
