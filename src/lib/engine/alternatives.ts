import { pointDistanceMeters, routeLengthMeters } from "./geo";
import { splitTrailsAtIntersections } from "./split-at-intersections";
import { matchRoute } from "./match";
import type { MatchedFeature, MineFeature, Route, Trail, TrackSegment } from "./types";

/** Endpoints of trail paths are snapped together within this distance (metres). */
export const SNAP_M = 1;
/** An alternative must start and finish within this distance of the original route's ends. */
export const ENDS_M = 30;
/** Features that count against a route: tier 1 (shafts) and tier 2 (adits). */
export const RISK_TIERS = [1, 2] as const;
/** Penalty per shaft/adit within 50 m of a trail path, used only to steer the search. */
const RISK_PENALTY_M = 5_000;
/** Penalty for re-using a path already chosen as an alternative (keeps alternatives different). */
const REUSE_PENALTY_M = 800;
const MAX_CANDIDATES = 4;
export const MAX_ALTERNATIVES = 2;

export interface GraphEdge {
  id: number;
  a: number;
  b: number;
  name: string;
  coords: [number, number][];
  length: number;
  /** Shafts and adits within 50 m of this path (computed once from real USGS records). */
  risk: number;
}

export interface TrailGraph {
  nodes: [number, number][];
  edges: GraphEdge[];
  adj: number[][]; // node -> incident edge ids
}

/** Options for graph building. `split: false` reproduces the endpoint-only graph (used by tests). */
export interface BuildGraphOptions {
  split?: boolean;
}

/**
 * Builds a graph whose nodes are trail endpoints and true mid-segment crossings
 * (snapped within SNAP_M) and whose edges are the split trail pieces. Splitting
 * happens first (turf lineIntersect, 1 m snapping) so trails that cross away
 * from their endpoints still connect. With `split: false` the old endpoint-only
 * graph is built, which tests use to prove that old routes still exist.
 */
export function buildTrailGraph(
  trails: Trail[],
  mines: MineFeature[],
  opts: BuildGraphOptions = {},
): TrailGraph {
  const pieces = opts.split === false ? trails : splitTrailsAtIntersections(trails);
  const nodes: [number, number][] = [];
  const nodeFor = (p: [number, number]): number => {
    for (let i = 0; i < nodes.length; i++) if (pointDistanceMeters(nodes[i], p) <= SNAP_M) return i;
    nodes.push(p);
    return nodes.length - 1;
  };
  const edges: GraphEdge[] = [];
  for (const t of pieces) {
    for (const s of t.segments) {
      if (s.coords.length < 2) continue;
      const a = nodeFor(s.coords[0]);
      const b = nodeFor(s.coords[s.coords.length - 1]);
      if (a === b) continue;
      const seg: TrackSegment = { coords: s.coords, trackName: t.name };
      const risk = matchRoute({ segments: [seg] }, mines).filter((m) =>
        (RISK_TIERS as readonly number[]).includes(m.tier),
      ).length;
      edges.push({ id: edges.length, a, b, name: t.name, coords: s.coords, length: routeLengthMeters([seg]), risk });
    }
  }
  const adj: number[][] = nodes.map(() => []);
  for (const e of edges) {
    adj[e.a].push(e.id);
    adj[e.b].push(e.id);
  }
  return { nodes, edges, adj };
}

/** Nearest graph node to a point, if it lies within `maxM`. */
export function nodeNear(g: TrailGraph, p: [number, number], maxM = ENDS_M): number | null {
  let best: number | null = null;
  let bestD = Infinity;
  g.nodes.forEach((n, i) => {
    const d = pointDistanceMeters(n, p);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return bestD <= maxM ? best : null;
}

/** Dijkstra over trail edges with extra per-edge cost. Returns the edge ids of the cheapest path, or null. */
export function shortestEdgePath(
  g: TrailGraph,
  s: number,
  f: number,
  extra: (e: GraphEdge) => number,
): number[] | null {
  const dist = new Map<number, number>([[s, 0]]);
  const prev = new Map<number, { node: number; edge: number }>();
  const done = new Set<number>();
  for (;;) {
    let u = -1;
    let du = Infinity;
    for (const [n, d] of dist)
      if (!done.has(n) && d < du) {
        du = d;
        u = n;
      }
    if (u < 0) break;
    if (u === f) break;
    done.add(u);
    for (const eid of g.adj[u]) {
      const e = g.edges[eid];
      const v = e.a === u ? e.b : e.a;
      const nd = du + e.length + extra(e);
      if (nd < (dist.get(v) ?? Infinity)) {
        dist.set(v, nd);
        prev.set(v, { node: u, edge: eid });
      }
    }
  }
  if (!dist.has(f)) return null;
  const path: number[] = [];
  let cur = f;
  while (cur !== s) {
    const p = prev.get(cur)!;
    path.push(p.edge);
    cur = p.node;
  }
  return path.reverse();
}

/** Turns a chain of edge ids (from node s) into one continuous track. */
export function edgesToRoute(g: TrailGraph, s: number, edgeIds: number[], id: string, name: string): Route {
  const coords: [number, number][] = [];
  let at = s;
  for (const eid of edgeIds) {
    const e = g.edges[eid];
    const forward = e.a === at;
    const c = forward ? e.coords : [...e.coords].reverse();
    coords.push(...(coords.length ? c.slice(1) : c));
    at = forward ? e.b : e.a;
  }
  return { id, name, segments: [{ coords }] };
}

export interface Alternative {
  route: Route;
  lengthM: number;
  tier1: number;
  tier2: number;
  total: number;
  startGapM: number;
  finishGapM: number;
  features: MatchedFeature[];
}

export type AlternativesResult =
  { status: "no-network"; message: string } | { status: "ok"; alternatives: Alternative[]; originalRisk: number };

function tierCounts(features: MatchedFeature[]) {
  return {
    tier1: features.filter((f) => f.tier === 1).length,
    tier2: features.filter((f) => f.tier === 2).length,
  };
}

/**
 * Finds up to MAX_ALTERNATIVES paths on the trail graph with the same start and finish (within ENDS_M)
 * as `original`, that have fewer shafts + adits (tier 1 + 2) within 50 m than the original.
 * Candidate paths come from penalised shortest-path searches; the penalties steer the search only.
 * Every reported number is computed from the real USGS mine records passed in.
 */
export function findAlternatives(
  original: Route,
  mines: MineFeature[],
  trails: Trail[],
  graph?: TrailGraph,
): AlternativesResult {
  const g = graph ?? buildTrailGraph(trails, mines);
  const oStart = original.segments[0].coords[0];
  const oSegs = original.segments;
  const oEnd = oSegs[oSegs.length - 1].coords[oSegs[oSegs.length - 1].coords.length - 1];
  const s = nodeNear(g, oStart);
  const f = nodeNear(g, oEnd);
  if (s === null || f === null || s === f) {
    return {
      status: "no-network",
      message:
        "No official trail starts or finishes within 30 m of this route's ends, so no alternative can be built from the trail network.",
    };
  }

  const originalFeatures = matchRoute(original, mines);
  const originalCounts = tierCounts(originalFeatures);
  const originalRisk = originalCounts.tier1 + originalCounts.tier2;

  const used = new Set<number>();
  const seen = new Set<string>();
  const found: Alternative[] = [];
  for (let attempt = 0; attempt < MAX_CANDIDATES; attempt++) {
    const path = shortestEdgePath(g, s, f, (e) => e.risk * RISK_PENALTY_M + (used.has(e.id) ? REUSE_PENALTY_M : 0));
    if (!path) break;
    path.forEach((id) => used.add(id));
    const key = [...path].sort((x, y) => x - y).join(",");
    if (seen.has(key)) continue;
    seen.add(key);

    const route = edgesToRoute(g, s, path, `alt${found.length + 1}`, `Alternative ${found.length + 1}`);
    const features = matchRoute(route, mines);
    const c = tierCounts(features);
    // Never more shafts than the original, and strictly fewer shafts + adits overall.
    if (c.tier1 > originalCounts.tier1 || c.tier1 + c.tier2 >= originalRisk) continue;
    const end = route.segments[0].coords[route.segments[0].coords.length - 1];
    found.push({
      route,
      lengthM: routeLengthMeters(route.segments),
      tier1: c.tier1,
      tier2: c.tier2,
      total: features.length,
      startGapM: round1(pointDistanceMeters(oStart, route.segments[0].coords[0])),
      finishGapM: round1(pointDistanceMeters(oEnd, end)),
      features,
    });
  }

  found.sort((a, b) => a.tier1 + a.tier2 - (b.tier1 + b.tier2) || a.lengthM - b.lengthM);
  return {
    status: "ok",
    alternatives: found
      .slice(0, MAX_ALTERNATIVES)
      .map((a, i) => ({ ...a, route: { ...a.route, id: `alt${i + 1}`, name: `Alternative ${i + 1}` } })),
    originalRisk,
  };
}

const round1 = (n: number) => Math.round(n * 10) / 10;
