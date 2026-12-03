import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  fitTransform,
  niceScaleBarM,
  project,
  unproject,
  type BBoxPlanar,
  type Origin,
  type Planar,
} from "@/lib/svg/project";

// Feature: judge-journey, Property 2: SVG projection round trip
describe("Property 2: SVG projection round trip", () => {
  const coloradoLon = fc.double({ min: -109.06, max: -102.04, noNaN: true });
  const coloradoLat = fc.double({ min: 36.99, max: 41.0, noNaN: true });

  it("unproject(project(p)) reproduces lon/lat within 1e-6 degrees", () => {
    const property = fc.property(coloradoLon, coloradoLat, coloradoLon, coloradoLat, (lon, lat, olon, olat) => {
      const origin: Origin = { lon: olon, lat: olat };
      const planar: Planar = project(lon, lat, origin);
      const [rlon, rlat] = unproject(planar, origin);
      expect(Math.abs(rlon - lon)).toBeLessThanOrEqual(1e-6);
      expect(Math.abs(rlat - lat)).toBeLessThanOrEqual(1e-6);
    });
    fc.assert(property, { numRuns: 100 });
  });

  it("fitTransform uses one uniform scale (distance ratios preserved)", () => {
    const side = fc.double({ min: 10, max: 100_000, noNaN: true });
    const property = fc.property(side, side, (w, h) => {
      const bbox: BBoxPlanar = { minX: 0, minY: 0, maxX: w, maxY: h };
      const fit = fitTransform(bbox, { w: 800, h: 500, pad: 40 });
      const px = fit.ox + w * fit.scale;
      const py = fit.oy + h * fit.scale;
      expect(px).toBeLessThanOrEqual(801);
      expect(py).toBeLessThanOrEqual(501);
      // Uniform: the same scale applies to both axes.
      expect(fit.scale).toBeGreaterThan(0);
      const horizontal = fitTransform({ ...bbox, maxY: 1 }, { w: 800, h: 500, pad: 40 });
      const vertical = fitTransform({ ...bbox, maxX: 1 }, { w: 800, h: 500, pad: 40 });
      expect(horizontal.scale).toBeCloseTo((800 - 80) / w, 9);
      expect(vertical.scale).toBeCloseTo((500 - 80) / h, 9);
    });
    fc.assert(property, { numRuns: 100 });
  });

  it("niceScaleBarM lands in the 60–140 px band when possible", () => {
    const pxPerMetre = fc.double({ min: 0.05, max: 20, noNaN: true });
    const property = fc.property(pxPerMetre, (ppm) => {
      const m = niceScaleBarM(ppm, 100);
      const px = m * ppm;
      const candidates = [10, 25, 50, 100, 200, 500, 1000, 2000, 5000, 10000];
      // The chosen length is always a candidate, and is in band whenever one exists.
      expect(candidates).toContain(m);
      const inBand = candidates.some((c) => c * ppm >= 60 && c * ppm <= 140);
      if (inBand) {
        expect(px).toBeGreaterThanOrEqual(60);
        expect(px).toBeLessThanOrEqual(140);
      }
    });
    fc.assert(property, { numRuns: 100 });
  });
});

