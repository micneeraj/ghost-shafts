import { describe, expect, it } from "vitest";
import { sameStartFinish } from "@/lib/engine/compare";
import { summarizeRoute, NO_FEATURES_TEXT } from "@/lib/engine/summary";
import type { Route } from "@/lib/engine/types";

const r = (id: string, pts: [number, number][]): Route => ({ id, name: id, segments: [{ coords: pts }] });

describe("compare + summary", () => {
  it("same start and finish within 30 m, either direction", () => {
    const a = r("a", [
      [-105.5, 39.8],
      [-105.49, 39.81],
    ]);
    const b = r("b", [
      [-105.49, 39.81],
      [-105.5, 39.8],
    ]); // reversed
    expect(sameStartFinish(a, b).same).toBe(true);
  });

  it("different finish is not the same", () => {
    const a = r("a", [
      [-105.5, 39.8],
      [-105.49, 39.81],
    ]);
    const b = r("b", [
      [-105.5, 39.8],
      [-105.45, 39.81],
    ]);
    expect(sameStartFinish(a, b).same).toBe(false);
  });

  it("zero features shows the explicit result text", () => {
    expect(
      summarizeRoute(
        r("x", [
          [-105.5, 39.8],
          [-105.49, 39.81],
        ]),
        [],
      ).text,
    ).toBe(NO_FEATURES_TEXT);
  });
});
