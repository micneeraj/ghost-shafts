# Trail crossings: live verification (Central City)

Run: 2026-12-02T18:14:56.396Z
Data: live USGS Mine Symbols and National Map trails (layer 37), fetched through the usgs-mcp server (`query_mines`, `match_route`, `scan_area`, `query_trails`) plus the layer-37 FeatureServer for path geometry (the same query the server runs internally).

## Acceptance numbers

- Route A: 1 recorded feature, objectid 202224 (Mine Shaft, Central City 1972, 3.51 m). Expected 1 shaft at about 4 m. Pass.
- Route B: 0 recorded features within 50 m. Expected 0. Pass.
- Area scan: 14 official trail names, 13 with a recorded feature within 50 m. Expected 13 of 14. Pass.
- Live mines in bbox: 1618; live trail paths: 45.

## Trail crossings on the live data

- Accepted intersection points between the 45 live trail paths: 29.
- Mid-segment crossings (a crossing that is not an endpoint of the path it cuts): 0. The Central City trail set connects only at shared endpoints, so the rebuilt graph is identical to the old one (old 36/45, rebuilt 36/45).
- The splitter still runs on every Safer Alternative call; it is exercised by the real demo GPX pair (Routes A and B cross each other mid-segment once, splitting both), covered by `tests/alternatives/trail-crossings.test.ts`.

## Safer Alternative on the rebuilt graph

- Alternative 1: 2.493 km, tier 1: 0, tier 2: 0, total features 0.
- Alternative 2: 2.955 km, tier 1: 0, tier 2: 0, total features 0.

The Easy Money path is still returned. No new alternative appears: the official Central City trails have no mid-segment crossing, so the rebuilt graph equals the old one. This is a data fact, not a failure of the splitter; the splitter is proven on the real GPX pair in the test suite.

Footer: Built by Neeraj Kumar.
