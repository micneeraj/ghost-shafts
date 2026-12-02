import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseGpx } from "@/lib/engine/gpx";
import { routeLengthMeters } from "@/lib/engine/geo";

const demo = (f: string) => fs.readFileSync(path.join(__dirname, "../../demo-data", f), "utf8");

describe("parseGpx", () => {
  it("keeps every trkseg as a separate segment (no phantom connector)", () => {
    const xml = `<?xml version="1.0"?><gpx version="1.1"><trk><name>T</name>
      <trkseg><trkpt lat="39.0" lon="-105.0"/><trkpt lat="39.0001" lon="-105.0"/></trkseg>
      <trkseg><trkpt lat="39.5" lon="-105.5"/><trkpt lat="39.5001" lon="-105.5"/></trkseg>
    </trk></gpx>`;
    const [r] = parseGpx(xml);
    expect(r.segments).toHaveLength(2);
    expect(r.segments[0].coords[1]).toEqual([-105, 39.0001]);
    expect(r.segments[1].coords[0]).toEqual([-105.5, 39.5]);
    // Length is only the sum of the two real segments, never the gap.
    const gap = 60_000;
    expect(routeLengthMeters(r.segments)).toBeLessThan(gap);
  });

  it("keeps multiple <trk> elements as separate routes", () => {
    const xml = `<gpx><trk><name>A</name><trkseg><trkpt lat="1" lon="1"/><trkpt lat="1.1" lon="1"/></trkseg></trk>
      <trk><name>B</name><trkseg><trkpt lat="2" lon="2"/><trkpt lat="2.1" lon="2"/></trkseg></trk></gpx>`;
    const routes = parseGpx(xml);
    expect(routes.map((r) => r.name)).toEqual(["A", "B"]);
  });

  it("parses the downloaded demo routes (real GPX files)", () => {
    const [a] = parseGpx(demo("route_A_fast_money.gpx"));
    const [b] = parseGpx(demo("route_B_easy_money.gpx"));
    expect(a.segments).toHaveLength(1);
    expect(b.segments).toHaveLength(1);
    expect(a.segments[0].coords.length).toBe(82);
    expect(b.segments[0].coords.length).toBe(193);
  });

  it("rejects non-GPX and empty input with readable errors", () => {
    expect(() => parseGpx("<html></html>")).toThrow(/not a GPX/);
    expect(() => parseGpx('<gpx version="1.1"></gpx>')).toThrow(/no <trk>/);
    expect(() => parseGpx("<gpx><trk><trkseg></trkseg></trk></gpx>")).toThrow(/no track points/);
  });

  it("rejects out-of-range coordinates", () => {
    expect(() =>
      parseGpx('<gpx><trk><trkseg><trkpt lat="95" lon="1"/><trkpt lat="1" lon="1"/></trkseg></trk></gpx>'),
    ).toThrow(/out of range/);
  });
});
