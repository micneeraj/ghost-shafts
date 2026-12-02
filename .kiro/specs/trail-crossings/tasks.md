# Implementation Plan: Trail Crossings

## Overview

Add a pure splitting step in front of `buildTrailGraph`: compute true line intersections between trail paths with `@turf/lineIntersect`, snap/dedupe within 1 m, split every path at its intersections, and rebuild the graph so crossings become nodes with risk recomputed per split edge from the real USGS records. All changes are in `src/lib/engine/` plus tests; `findAlternatives` and the screens pick up the rebuilt graph without signature changes. Verified with fast-check property tests over the real Central City fixtures, acceptance tests on the demo route pair, and live usgs-mcp verification.

## Tasks

- [x] 1. Engine: pure intersection splitter module `src/lib/engine/split-at-intersections.ts`
  - [-] 1.1 Implement `findIntersections(paths: TrackSegment[]): [number, number][]`
    - Bounding-box pre-filter per distinct path pair using `paddedBBox(segments, 10)`; skip non-overlapping pairs
    - Compute true line crossings with `lineIntersect` from `@turf/turf` on each candidate pair; record each point as a candidate on both paths; never invent points (overlaps yield their own endpoints)
    - _Requirements: 1.1, 1.4_
  - [x] 1.2 Implement 1 m snapping/dedupe of candidate points
    - Greedy accept-or-snap against accepted points using `pointDistanceMeters`, `SNAP_M = 1`; also snap candidates within 1 m of a path endpoint
    - _Requirements: 1.2_
  - [x] 1.3 Implement `splitPath` and export `splitTrailsAtIntersections(trails: Trail[]): Trail[]`
    - For each path, project its accepted intersection points onto the closest segment (`pointToSegmentMeters` threshold 1 m, clamped `t`), sort by `(segmentIndex, t)`, cut the coordinate array inserting the exact snapped intersection coordinate at each boundary
    - Pieces keep the parent trail name via `TrackSegment.trackName`; drop pieces with < 2 coordinates; pass degenerate paths (< 2 coords) through unchanged
    - Module stays pure: imports only `geo.ts` helpers and `@turf/turf`, no network, DOM, or React
    - _Requirements: 1.3, 4.3_

- [x] 2. Engine: wire splitting into `buildTrailGraph` with risk re-computation
  - [x] 2.1 Add `opts?: { split?: boolean }` to `buildTrailGraph` (default `split: true`; `split: false` reproduces today's endpoint-only graph for tests), calling `splitTrailsAtIntersections` first
    - _Requirements: 1.3, 5.1_
  - [x] 2.2 Rebuild nodes/edges over split pieces unchanged
    - Endpoints and intersection coordinates snap within `SNAP_M`; each piece becomes one `GraphEdge` with `coords`, `length = routeLengthMeters([piece])`, `risk = matchRoute(piece, mines)` filtered to tiers 1 and 2; closed loops (`a === b`) with interior crossings now yield edges
    - _Requirements: 1.2, 1.5, 4.1, 4.2_
  - [x] 2.3 Keep `findAlternatives` and its guarantees unchanged on the rebuilt graph (same-ends 30 m, tier 1 no greater, tier 1 + 2 strictly less, at most two, risk-then-length order, existing no-alternative sentence)
    - _Requirements: 5.1, 5.2, 5.3_

- [x] 3. Tests: property tests in `tests/alternatives/trail-crossings.test.ts` (fast-check, ÃƒÂ¢Ã¢â‚¬Â°Ã‚Â¥100 runs, real fixtures only)
  - [x] 3.1 Property 1: Splitting preserves total length (Ãƒâ€šÃ‚Â±0.5 m) over random real trail subsets
    - **Property 1: Splitting preserves total length**
    - **Validates: Requirements 2.1, 2.2, 1.3**
  - [x] 3.2 Property 2: Splitting reconstructs the original paths (concatenation minus cut coordinates equals original; each intersection within 1 m of both paths it split)
    - **Property 2: Splitting reconstructs the original paths**
    - **Validates: Requirements 1.1, 1.3**
  - [x] 3.3 Property 3: Accepted intersections are deduped (> 1 m apart; endpoint-proximal ones snap to the endpoint node)
    - **Property 3: Accepted intersections are deduped**
    - **Validates: Requirements 1.2**
  - [x] 3.4 Property 4: Original endpoints survive as nodes (within 1 m) over random subsets
    - **Property 4: Original endpoints survive as nodes**
    - **Validates: Requirements 3.1**
  - [x] 3.5 Property 5: Connectivity preserved by the rebuild (old-graph node pairs stay connected; old paths still findable; compare `buildTrailGraph(trails, mines, { split: false })` vs default)
    - **Property 5: Connectivity is preserved by the rebuild**
    - **Validates: Requirements 3.2, 3.3**
  - [x] 3.6 Property 6: Path-level risk equals the union of piece-level risks (objectid sets within 50 m; each edge's risk equals direct `matchRoute` tier 1+2 count)
    - **Property 6: Path-level risk equals the union of piece-level risks**
    - **Validates: Requirements 4.1, 4.2**
  - [x] 3.7 Property 7: Alternative guarantees hold on the rebuilt graph for random real shortest-path originals
    - **Property 7: Alternative guarantees hold on the rebuilt graph**
    - **Validates: Requirements 5.2**

- [x] 4. Tests: example/acceptance tests on real Central City fixtures
  - [x] 4.1 Mid-segment crossing test: two real trail paths that cross produce a shared crossing node in the graph; split edge lengths from original subsequences
    - _Requirements: 1.1, 1.3, 2.2_
  - [x] 4.2 Demo acceptance: `findAlternatives(routeA, mines, trails)` on the rebuilt graph still returns the Easy Money alternative with 0 features; Route A's original risk stays 1; Summit-only subset still returns the no-network result
    - _Requirements: 5.1, 5.2, 5.3_
  - [x] 4.3 Existing `tests/alternatives/safer-alternative.test.ts` passes unchanged
    - _Requirements: 5.2, 7.1_

- [x] 5. Checkpoint - Ensure all tests pass, ask the user if questions arise.
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Verification: real-data verification via usgs-mcp (record results in `demo-data/` or a `docs/` note)
  - [x] 6.1 Route A: exactly 1 shaft (objectid 202224) within 50 m at ÃƒÂ¢Ã¢â‚¬Â°Ã‹â€  4 m
    - _Requirements: 6.1, 6.5_
  - [x] 6.2 Route B: 0 features within 50 m (zero sentence)
    - _Requirements: 6.2, 6.5_
  - [x] 6.3 Area scan: 13 features across 14 official trails
    - _Requirements: 6.3, 6.5_
  - [x] 6.4 Demo pair on the rebuilt graph: Easy Money still returned; report whether any new alternative appears; investigate and document any changed number
    - _Requirements: 6.4, 6.5_

- [x] 7. Gates: suite green
  - [x] 7.1 `npm run test`, `npm run build`, `npm run lint` (zero warnings) pass; `npm run check:wording` passes with no new user-facing strings
    - _Requirements: 7.2, 7.3, 4.3_
  - [x] 7.2 Confirm no changes outside the trail-crossings scope (engine, tests, verification only; README "Built with Kiro" untouched)
    - _Requirements: 8.1_

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Property tests draw inputs only from real data (`fixtures/trails_centralcity_bbox.json`, `fixtures/mines_centralcity_bbox.json`, demo GPX) ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â never synthetic mine or trail data
- Implementation language: TypeScript (per design; all engine code is pure, no network/DOM/React)

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["1.3"] },
    { "id": 2, "tasks": ["2.1", "2.2"] },
    { "id": 3, "tasks": ["2.3"] },
    { "id": 4, "tasks": ["4.1", "4.2"] },
    { "id": 5, "tasks": ["3.1", "3.2", "3.3", "3.4", "3.5", "3.6", "3.7"] },
    { "id": 6, "tasks": ["4.3"] },
    { "id": 7, "tasks": ["5"] },
    { "id": 8, "tasks": ["6.1", "6.2", "6.3", "6.4"] },
    { "id": 9, "tasks": ["7.1", "7.2"] }
  ]
}
```
