import { parseGpx } from "@/lib/engine/gpx";
import type { Route } from "@/lib/engine/types";

/** The two Central City demo routes (real GPX, rebuilt from official trail data and checked). */
export async function loadDemoRoutes(): Promise<Route[]> {
  const [a, b] = await Promise.all([
    fetch("/demo/route_A_fast_money.gpx").then((r) => {
      if (!r.ok) throw new Error("Could not load demo Route A");
      return r.text();
    }),
    fetch("/demo/route_B_easy_money.gpx").then((r) => {
      if (!r.ok) throw new Error("Could not load demo Route B");
      return r.text();
    }),
  ]);
  const [ra] = parseGpx(a, "Route A");
  const [rb] = parseGpx(b, "Route B");
  return [
    { ...ra, id: "A", name: "Route A · Fast Money + Hard Money" },
    { ...rb, id: "B", name: "Route B · Easy Money" },
  ];
}
