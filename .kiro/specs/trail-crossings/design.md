# Design: Trail Crossings

## Overview

Today the trail graph in `src/lib/engine/alternatives.ts` only connects trail paths at shared endpoints (snapped within 1 m). Where two official trails cross mid-segment, there is no node at the crossing, so the Safer Alternative search cannot switch trails there. This design adds a pure splitting step in front of `buildTrailGraph`: compute true line intersections between trail paths with `@turf/lineIntersect`, snap/dedupe them within 1 m, split every path at its intersection points, and build the graph from the split pieces. Crossings become nodes; risk counts are recomputed per split edge from the same real USGS records. All new code is pure TypeScript in `src/lib/engine/` with no network, DOM, or React dependencies, so no screen changes and no fetch changes are needed beyond passing the rebuilt graph through the existing `graph?` parameter.

## Architecture

New pure module in front of the existing graph builder; everything else (search, screens, fetch) is untouched.

- `src/lib/engine/split-at-intersections.ts` (new): pure geometry. Exports `splitTrailsAtIntersections(trails: Trail[]): Trail[]` and small helpers (`findIntersections`, `snapPoints`, `splitPath`). No graph knowledge, no mines, no I/O.
- `src/lib/engine/alternatives.ts` (modified): `buildTrailGraph(trails, mines)` calls `splitTrailsAtIntersections` first, then builds nodes and edges from split pieces exactly as it does today from whole paths. Public signatures (`buildTrailGraph`, `nodeNear`, `shortestEdgePath`, `edgesToRoute`, `findAlternatives`) do not change, so `findAlternatives` and the Route Check screen get crossings for free.
- `tests/alternatives/trail-crossings.test.ts` (new): unit, acceptance, and property tests, real fixtures only.
- `tests/alternatives/safer-alternative.test.ts` (existing): must keep passing; the rebuilt graph is a superset of the old, so the Easy Money acceptance and the no-network case are unchanged in meaning.

A new module rather than extending `alternatives.ts` keeps the geometry isolated and testable, and `alternatives.ts` stays about search.

```mermaid
flowchart LR
  trails[Trail[] from fixtures / USGS tiles] --> split[splitTrailsAtIntersections<br/>bbox prefilter, lineIntersect,<br/>snap 1 m, split paths]
  split -->|Trail[] of pieces| build[buildTrailGraph<br/>endpoint + crossing nodes,<br/>risk per piece]
  mines[MineFeature[] real USGS] --> build
  build -->|TrailGraph| search[shortestEdgePath / findAlternatives unchanged]
  search --> panel[Alternatives panel, unchanged]
```

## Components and Interfaces

`src/lib/engine/split-at-intersections.ts` (new, pure):

```ts
/** Splits every trail path at true line intersections with other paths.
 *  Pure: same input, same output. Adds no coordinates except the crossing points themselves. */
export function splitTrailsAtIntersections(trails: Trail[]): Trail[];

/** All deduped intersection points across the trail set (exported for tests). */
export function findIntersections(paths: TrackSegment[]): [number, number][];
```

`src/lib/engine/alternatives.ts` (modified, signatures unchanged):

```ts
export function buildTrailGraph(trails: Trail[], mines: MineFeature[], opts?: { split?: boolean }): TrailGraph;
// opts.split defaults to true; { split: false } builds today's endpoint-only graph
// (used by tests to prove route preservation).

export function nodeNear(g: TrailGraph, p: [number, number], maxM?: number): number | null;
export function shortestEdgePath(g: TrailGraph, s: number, f: number, extra: (e: GraphEdge) => number): number[] | null;
export function edgesToRoute(g: TrailGraph, s: number, edgeIds: number[], id: string, name: string): Route;
export function findAlternatives(original: Route, mines: MineFeature[], trails: Trail[], graph?: TrailGraph): AlternativesResult;
```

`buildTrailGraph` calls `splitTrailsAtIntersections` first unless `opts.split === false`. No screen, provider, or API route changes.

## Algorithm

### 1. Candidate pair pre-filter (bounding boxes)

For each ordered pair of trail path segments `(P, Q)` with `P !== Q`, compute both padded bounding boxes (`paddedBBox` from `geo.ts`, pad 0 works, but use a small pad of 10 m to be safe against numeric jitter). Skip the pair when the boxes do not overlap. The Central City fixture has 14 trails and few dozen path segments, so the filter is an optimization, not a correctness requirement; it only prunes pairs that cannot intersect. Correctness comes from step 2.

### 2. True intersections with `@turf/lineIntersect`

For each candidate pair, call `lineIntersect(lineString(P.coords), lineString(Q.coords))` (from `@turf/turf`, which re-exports `@turf/line-intersect`). The result is a FeatureCollection of points where the two linestrings' segments truly cross. Per `@turf/line-intersect` docs it uses `sweepline-intersections` and returns every crossing point of the two lines, including points where they touch. Each returned point is recorded as a candidate split point on both `P` and `Q`. Overlaps (shared runs of coordinates) yield the overlap endpoints as intersections; we do not invent extra points, satisfying Req 1.4.

Note: `lineIntersect` returns the crossing coordinates only, without parametric positions. To split we must re-project each intersection point onto the path it belongs to.

### 3. Snapping and dedupe (1 m)

Collect all intersection points across all pairs, then merge: start with an empty list of accepted points; for each candidate, if it lies within `SNAP_M = 1` m of an already accepted point (Haversine, `pointDistanceMeters`), snap it to that accepted point (reuse its coordinates); otherwise accept it as a new point. This merges clustered crossings (e.g. two nearly-identical computed points from the same physical junction) into one node. The same merge is applied when a candidate lies within 1 m of a path endpoint, which the graph builder's existing `nodeFor` would merge anyway; doing it here keeps split points consistent with node identity.

### 4. Splitting a path at its intersection points

For each trail path `P` and the set `S` of accepted intersection points assigned to it:

1. Walk `P`'s coordinate list. For each point `s ∈ S`, find the segment of `P` (pair of consecutive coordinates) whose bounding box contains `s` and whose distance to `s` is minimal (`pointToSegmentMeters`, threshold 1 m, since a snapped point may sit slightly off the line). Record `(segmentIndex, t)` where `t` is the linear interpolation parameter of the projection of `s` onto that segment (computed with standard closest-point-on-segment math in lon/lat space; distances are sub-metre so planar interpolation error is negligible at trail scales).
2. Sort the recorded parameters by `(segmentIndex, t)`.
3. Cut the coordinate array: between consecutive cut positions, emit a piece whose coordinates are the original subsequence with the cut point (the exact snapped intersection coordinate) inserted at each boundary. Concretely, if cut positions on segment `i` between original coords `i` and `i+1`, that cut coordinate replaces the interior boundary: piece coordinates are `P[0..i], cut, P[i+1..]`, and so on. Two cuts on the same segment produce `P[0..i], cut1, cut2, P[i+1..]` in order.
4. Pieces with fewer than 2 coordinates are dropped (cannot happen by construction, but guarded).

Each piece keeps the parent trail's name via the existing `TrackSegment.trackName`, so split edges still report the official trail name. Split edges carry no distance error: each piece's geometry is a subsequence of the original coordinates plus at most two inserted points that lie on the line, so the geodesic length sum matches the original within floating-point error (well under 0.5 m; property-tested in Req 2.1).

### 5. Graph rebuild from split pieces

`buildTrailGraph(trails, mines)` becomes:

1. `const split = splitTrailsAtIntersections(trails)` — a `Trail[]` with the same trail names, but each original path replaced by its pieces.
2. Run the existing node/edge construction unchanged over `split`: endpoints snap within `SNAP_M` (the intersection coordinates were already deduped to be > 1 m apart, so each becomes its own node or merges with an endpoint node), and each piece becomes one `GraphEdge` with `coords`, `length = routeLengthMeters([piece])`, and `risk = matchRoute(piece, mines)` filtered to tiers 1 and 2.

Because the old builder only ever connected whole paths at endpoints, and the split pieces partition each whole path, the new graph contains every old node and every old connection: an old endpoint is still the endpoint of the first/last piece, and two paths that shared a snapped endpoint still share it. Splitting only adds nodes (crossings) and subdivides edges, never removes them. A path that had `a === b` after snapping (closed loop) is skipped today; with splitting, a closed loop with interior crossings becomes several edges — this is a deliberate improvement, and only affects paths that were previously invisible to the graph.

`edgesToRoute` chains split edges with shared endpoints just as it chained whole paths, so alternative tracks remain continuous.

### 6. Search and risk

`shortestEdgePath`, `findAlternatives`, penalties, and candidate filtering are unchanged. Risk per split edge is the count of tier 1/2 mine features within 50 m of that piece (`matchRoute` on the piece alone, same rule as before). The path-level consistency in Req 4.2 follows because `matchRoute` takes the minimum distance per objectid across all segments of a route: a feature within 50 m of some piece of a path is within 50 m of the path, so path-level risk equals the union of features matched by its pieces. No recomposition code is needed for reported numbers — `findAlternatives` always calls `matchRoute` on the final chained route.

## Data Models

No new exported types beyond one internal shape in the new module:

```ts
/** An accepted, deduped crossing: exact coordinates plus which paths it came from. */
interface IntersectionPoint {
  coord: [number, number];   // snapped, deduped (>= 1 m from every other accepted point)
  on: number[];               // indices into the input path list it splits
}
```

`Trail`, `TrackSegment`, `TrailGraph`, `GraphEdge` are unchanged (in `types.ts` / `alternatives.ts`). The split module's public surface is one function:

```ts
/** Splits every trail path at true line intersections with other paths.
 *  Pure: same input, same output. Adds no coordinates except the crossing points themselves. */
export function splitTrailsAtIntersections(trails: Trail[]): Trail[];
```

## Invariants

- **Length (Req 2.1, ±0.5 m).** Each piece is the original subsequence plus on-line cut points, so `Σ piece length = original length` up to floating point. Property test with fast-check over subsets of the real Central City trails.
- **Endpoint preservation (Req 3.1).** Every original path endpoint survives as the first/last coordinate of the first/last piece; the existing `nodeFor` turns it into the same node as before. Property test.
- **Route preservation (Req 3.2, 3.3).** The rebuilt graph is the old graph plus subdivision nodes: any path found before is found after, because following the same sequence of original paths through their pieces (any piece chain) reproduces it. Property test: for random node pairs connected on the old graph, the pair is connected on the new graph and the old shortest path's coordinate sequence is still walkable (each old edge's full coordinate run exists as a concatenation of new edges between its endpoints).
- **Risk honesty (Req 4.1).** Risk counts are only ever computed by `matchRoute` from the loaded real records; no arithmetic on counts.
- **Purity (Req 4.3).** The new module imports only `geo.ts` helpers and `@turf/turf`; no `fetch`, no DOM, no React.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Reflection on redundancy: criteria 3.2 and 3.3 state the same guarantee (connectivity preservation) and are combined; 1.3 (splitting covers the path) is subsumed by the reconstruction property below, since a missed split point would break reconstruction; 4.1 is definitional (it describes how the builder computes risk) and is covered by the path/piece consistency property and an example test; 2.2 is covered by the tight length bound.

### Property 1: Splitting preserves total length

*For any* subset of the real Central City trail set, the sum of the geodesic lengths of all split pieces equals the total length of the original paths within 0.5 m.

**Validates: Requirements 2.1, 2.2, 1.3**

### Property 2: Splitting reconstructs the original paths

*For any* trail set, concatenating the pieces of each original path (dropping the inserted cut coordinates) recovers the original path's coordinate sequence, and every accepted intersection coordinate lies within 1 m of both of the paths it split.

**Validates: Requirements 1.1, 1.3**

### Property 3: Accepted intersections are deduped

*For any* trail set, any two distinct accepted intersection coordinates are more than 1 m apart, and any intersection lying within 1 m of an original endpoint is snapped to that endpoint's node.

**Validates: Requirements 1.2**

### Property 4: Original endpoints survive as nodes

*For any* subset of the real trail set, every original trail path endpoint has a node in the rebuilt graph within 1 m.

**Validates: Requirements 3.1**

### Property 5: Connectivity is preserved by the rebuild

*For any* subset of the real trail set and any two nodes connected in the old endpoint-only graph, those nodes remain connected in the rebuilt graph, and every path found on the old graph remains findable on the rebuilt graph.

**Validates: Requirements 3.2, 3.3**

### Property 6: Path-level risk equals the union of piece-level risks

*For any* trail path, the set of mine feature objectids matched within 50 m of the whole path equals the union of objectids matched within 50 m of its split pieces, and each split edge's risk count equals its `matchRoute` tier 1 + 2 count.

**Validates: Requirements 4.1, 4.2**

### Property 7: Alternative guarantees hold on the rebuilt graph

*For any* original route drawn as a real shortest path on the rebuilt Central City graph, every alternative found has its ends within 30 m of the original's ends, never more tier 1 features than the original, strictly fewer tier 1 + 2 features, at most two alternatives, ordered by risk then length.

**Validates: Requirements 5.2**

All property tests draw inputs only from the real fixtures (`fixtures/trails_centralcity_bbox.json`, `fixtures/mines_centralcity_bbox.json`) and demo GPX, per the data rules. Non-property criteria: 5.1 and 5.3 are example/acceptance tests on the demo pair; 6.1–6.4 are live-data verification; 7.2–7.3 are smoke gates; 4.3, 7.1, 6.5, 8.1 are structural or process rules checked by inspection and lint.

## Error Handling

- **Degenerate paths**: paths with fewer than 2 coordinates are skipped by the existing builder; the splitter never receives them for pair testing and simply passes them through unchanged.
- **Coincident/duplicate paths**: `lineIntersect` of a path with itself is not attempted (pairs are distinct paths); two identical paths from different trails produce intersection points along the shared run, which are deduped by the 1 m rule; each path still gets split, and the graph gains parallel edges between the same nodes, which Dijkstra handles.
- **No intersections**: `splitTrailsAtIntersections` returns the input unchanged (structurally), so the graph is exactly today's graph; the no-network message (Req 5.3) is untouched.
- **Numeric jitter**: all snapping uses a 1 m threshold against geodesic distance; cut insertion uses projections within 1 m of the line, so a point that projects outside a segment's span (t < 0 or t > 1) is clamped to the segment endpoint, which then merges with the endpoint node.
- **Closed loops** (`a === b` after snapping): previously skipped entirely; now a loop with interior crossings yields real edges. A loop with no crossings is still skipped (unchanged behavior, documented limit).
- **Empty mines array**: risk counts are 0 for all edges; splitting itself does not touch mines.

## Testing Strategy

Property-based testing applies (pure geometry and graph logic, large input space via random real-trail subsets, cheap in-memory runs). Library: `fast-check` (already a dependency), minimum 100 iterations per property, each test tagged `**Feature: trail-crossings, Property {n}: {text}**` in a comment.

Property tests (`tests/alternatives/trail-crossings.test.ts`), generators over real data:
- Random non-empty subsets of the 14 real trails (fc.sample from the fixture array) — Properties 1, 2, 3, 4, 6.
- Random node pairs on old vs new graph — Property 5 (requires the old endpoint-only builder, kept as `buildTrailGraph` with an options flag `{ split: false }` or a small internal copy in the test).
- Random real shortest paths as originals — Property 7.

Unit / example tests:
- Two real trail paths known to cross mid-segment in the Central City fixture produce a split; the crossing node exists in the graph and is shared.
- Demo acceptance: `findAlternatives(routeA, mines, trails)` on the rebuilt graph still returns the Easy Money-length alternative with 0 features; Route A's original risk stays 1; the Summit-only subset still returns `no-network`.
- Each split edge's `risk` equals a direct `matchRoute` call on the piece (spot-check example, complements Property 6).

Verification (live, via usgs-mcp, recorded as a `demo-data/` or `docs/` note):
1. Route A: exactly 1 shaft, objectid 202224, ≈4 m.
2. Route B: 0 features within 50 m, zero-sentence shown.
3. Area scan: 13 features across 14 official trails.
4. Demo pair on the rebuilt graph: Easy Money still returned; report whether any additional alternative appears (expected: possibly none, since candidates are still capped at 2 and ordered by risk).

Gates: `npm run test`, `npm run build`, `npm run lint` (zero warnings), `npm run check:wording` (no new user-facing strings are added at all, since the change is engine-only; the wording check guards against accidental additions).

## Out of scope

No screen, wording, or README changes. The README "Built with Kiro" section stays untouched (Req 8.1).
