import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { nearestPointOnSegments, pointToSegmentMeters, pointToSegmentsMeters } from "@/lib/engine/geo";
import type { TrackSegment } from "@/lib/engine/types";

// Feature: judge-journey, Property 3: Drawn evidence distance equals engine distance
describe("Property 3: drawn evidence distance equals engine distance", () => {
  const lon = fc.double({ min: -105.6, max: -105.4, noNaN: true });
  const lat = fc.double({ min: 39.75, max: 39.85, noNaN: true });
  const segmentsArb = fc.array(
    fc.array(fc.tuple(lon, lat), { minLength: 2, maxLength: 8 }),
    { minLength: 1, maxLength: 3 },
  );

  it("nearestPointOnSegments distance matches pointToSegmentsMeters within 0.01 m", () => {
    const property = fc.property(lon, lat, segmentsArb, (px, py, segs) => {
      const segments: TrackSegment[] = segs.map((coords) => ({ coords }));
      const np = nearestPointOnSegments([px, py], segments);
      const engine = pointToSegmentsMeters([px, py], segments);
      if (np === null) {
        expect(Number.isFinite(engine)).toBe(false);
        return;
      }
      expect(Math.abs(np.distanceM - engine)).toBeLessThanOrEqual(0.01);
      // The returned point lies on one of the segments (its distance to that segment ~ 0).
      const dToItsSegment = pointToSegmentMeters(np.point, segments[np.segmentIndex]);
      expect(dToItsSegment).toBeLessThanOrEqual(0.01);
    });
    fc.assert(property, { numRuns: 100 });
  });

  it("returns null only when no segment has two coordinates", () => {
    expect(nearestPointOnSegments([1, 1], [{ coords: [[1, 1]] }])).toBeNull();
  });
});
