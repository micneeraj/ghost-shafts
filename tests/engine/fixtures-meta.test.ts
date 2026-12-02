import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const dir = path.join(__dirname, "../../fixtures");

describe("recorded USGS fixtures", () => {
  const data = fs.readdirSync(dir).filter((f) => f.endsWith(".json") && !f.endsWith(".meta.json"));
  it("has at least one recorded fixture", () => expect(data.length).toBeGreaterThan(0));
  it.each(data)("%s has a sidecar .meta.json with query URL and capture date", (f) => {
    const meta = JSON.parse(fs.readFileSync(path.join(dir, f.replace(/\.json$/, ".meta.json")), "utf8"));
    expect(meta.query_url_base).toMatch(/^https:\/\/(energy\.usgs\.gov|carto\.nationalmap\.gov)/);
    expect(new Date(meta.captured_utc).toString()).not.toBe("Invalid Date");
    const body = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
    expect(body.features.length).toBe(meta.feature_count);
  });
});
