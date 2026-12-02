import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from "lz-string";
import type { Route, TrackSegment } from "@/lib/engine/types";

/** Compact geometry payload: segments kept separate, 6 dp (~0.1 m). No database. */
interface Packed {
  v: 1;
  r: { n: string; s: [number, number][][] }[];
}

const r6 = (n: number) => Math.round(n * 1e6) / 1e6;

export function encodeRoutes(routes: Route[]): string {
  const packed: Packed = {
    v: 1,
    r: routes.map((r) => ({
      n: r.name,
      s: r.segments.map((s) => s.coords.map(([x, y]) => [r6(x), r6(y)] as [number, number])),
    })),
  };
  return compressToEncodedURIComponent(JSON.stringify(packed));
}

export function decodeRoutes(payload: string): Route[] | null {
  try {
    const json = decompressFromEncodedURIComponent(payload);
    if (!json) return null;
    const p = JSON.parse(json) as Packed;
    if (p.v !== 1 || !Array.isArray(p.r)) return null;
    return p.r
      .map((r, i) => {
        const segments: TrackSegment[] = r.s
          .filter((c) => c.length >= 2 && c.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)))
          .map((coords) => ({ coords }));
        return { id: `s${i + 1}`, name: String(r.n).slice(0, 120), segments };
      })
      .filter((r) => r.segments.length > 0);
  } catch {
    return null;
  }
}

export function permalinkFor(origin: string, routes: Route[]): string {
  return `${origin}/report#z=${encodeRoutes(routes)}`;
}

export function readPayloadFromHash(hash: string): string | null {
  const m = hash.match(/[#&]z=([^&]+)/);
  return m ? m[1] : null;
}
