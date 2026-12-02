import { describe, expect, it } from "vitest";
import { bandFor, tierFor } from "@/lib/engine/severity";

describe("severity tiers", () => {
  it.each([
    ["Mine Shaft", 1],
    ["Air Shaft", 1],
    ["Vertical Shaft", 1],
    ["Adit", 2],
    ["Prospect Pit", 3],
    ["Quarry", 4],
    ["Dump", 4],
    ["Tailings", 4],
  ] as const)("%s is tier %i", (type, tier) => {
    expect(tierFor(type)).toBe(tier);
  });

  it("distance bands: <10, 10-25, 25-50", () => {
    expect(bandFor(0)).toBe("under10");
    expect(bandFor(9.99)).toBe("under10");
    expect(bandFor(10)).toBe("10to25");
    expect(bandFor(25)).toBe("10to25");
    expect(bandFor(25.01)).toBe("25to50");
    expect(bandFor(50)).toBe("25to50");
  });
});
