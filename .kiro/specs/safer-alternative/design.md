# Design: Safer Alternative

## Where things live
- `src/lib/engine/alternatives.ts`: pure. `buildTrailGraph(trails, mines)`, `nodeNear`, `shortestEdgePath`, `edgesToRoute`, `findAlternatives(original, mines, trails, graph?)`. No network, no React.
- `src/lib/client/use-matches.ts`: `fetchTrails` (existing, tiles and dedupes trail paths).
- `src/components/alternatives-panel.tsx`: presentational panel. State lives in `src/app/check/check-view.tsx`, set from click handlers only (no effects), so loading is explicit.
- `src/components/map/gl-map.tsx`: unchanged API. Route Check passes alternative lines in the same `lines` prop.

## Algorithm
1. Snap trail path endpoints within `SNAP_M = 1` m into nodes. Each official path is one edge.
2. Risk per edge = number of tier 1 and 2 features within 50 m of that path (`matchRoute` on the edge alone).
3. Start node `s` and finish node `f` are the nearest nodes to the original ends, each within `ENDS_M = 30` m.
4. Run up to 4 Dijkstra searches. Edge cost = length + 5000 m × risk + 800 m if the edge was already used by an earlier search. The penalties steer the search only. They never appear in a reported number.
5. Turn each distinct path into a single continuous track (edges chained in order, shared endpoints not repeated).
6. Count features with `matchRoute` on the candidate track, using real USGS records. Keep the candidate only if it meets REQ-5 and REQ-6.
7. Sort by risk count, then length, and keep at most 2.

Why whole paths as edges: alternatives can only switch trails at endpoints. Real trail junctions are mostly endpoints, but a crossing with no shared endpoint is not a switch point. This is a stated limit.

## Numbers on screen
- Length: sum of geodesic segment lengths (`routeLengthMeters`).
- Counts: `matchRoute` on the alternative, same 50 m rule as the original.
- Gaps: distance between the original's ends and the alternative's ends.

## Testing
- Acceptance (`tests/alternatives`): Route A yields a ≈2.96 km alternative with zero features and the same ends. Route A's shaft counts as 1 in the original.
- Property (fast-check, real graph): for random node pairs on the real Central City graph, the original is the unpenalised shortest path. Every alternative has the same start and finish within 30 m, and never more tier 1 features than the original.
- No-network case: a real subset (Summit Trail only) that does not reach Route A's ends returns `no-network`.

## Map fit fix
`fitKey` in Route Check includes each route's id, segment count, first coordinate, and visible set. Previously it used the id list and the count, so reloading the same ids did not refit.
