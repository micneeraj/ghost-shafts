# Ghost Shafts: test report

Run date: 2026-12-02 Â· Machine: Windows 11 Home (10.0.26300) Â· Node 24.20.0 Â· npm 11.19.0 Â· Chromium (Playwright)

## Summary

| Check | Command | Result |
| --- | --- | --- |
| Production build | `npm run build` | **Pass** (all 6 screens and 3 API routes compiled) |
| Unit, property-based and real-data acceptance tests | `npm run test` | **31 / 31 pass** (6 files) |
| Lint | `npm run lint` | **Pass**, 0 errors, 0 warnings |
| Type check | `npx tsc --noEmit` | **Pass** |
| Browser click-through, 6 screens + mobile pass | `npx playwright test` | **Pass**, no console or page errors |

## Real-data acceptance numbers

Inputs: `demo-data/route_A_fast_money.gpx`, `demo-data/route_B_easy_money.gpx`, and the recorded USGS fixtures in `fixtures/` (captured 2026-12-02, query URLs in the `.meta.json` sidecars).

| Requirement | Expected | Actual | Status |
| --- | --- | --- | --- |
| Route A matches | exactly 1 feature | 1 feature | Pass |
| Route A feature | objectid 202224, Mine Shaft, Central City 1972 | objectid 202224, Mine Shaft, Central City 1972 | Pass |
| Route A distance | 4 m (Â±1) | 3.51 m (shown as 4 m) | Pass |
| Route A length | â‰ˆ 1.85 km | 1.845 km (shown as 1.85 km) | Pass |
| Route B matches | 0 | 0 | Pass |
| Route B length | â‰ˆ 2.96 km | 2.956 km (shown as 2.96 km) | Pass |
| Same start & finish | true | true (start gap 0 m, finish gap 0 m) | Pass |
| Area scan: distinct trail names | 14 | 14 | Pass |
| Area scan: names with â‰¥1 feature within 50 m | 13 | 13 | Pass |
| Easy Money Trail | the clean one (0) | 0 | Pass |

Note on distance display: the engine keeps two decimals (3.51 m). The UI and the sentence show whole metres. The test asserts the acceptance value with the Â±1 m tolerance.

### Area scan, per trail name (Central City bbox)

| Trail | Features within 50 m |  | Trail | Features within 50 m |
| --- | ---: | --- | --- | ---: |
| Paymaster Trail | 11 | | Belden Trail | 2 |
| Millsite Trail | 11 | | Claim Jumper Trail | 1 |
| Historic Gilpin Tram Trail | 17 | | Fast Money Trail | 1 |
| Hard Money Trail | 5 | | Easy Money Trail | **0** |
| Bonanza Trail | 5 | | Summit Trail | 3 |
| Chase Gulch Road | 6 | | Quartz Valley Trail | 3 |
| Continental Trail | 3 | | Crosscut Trail | 3 |

Total: 14 names, 13 with a feature. The same numbers come from the engine (vitest) and from the Area Scan screen in the browser.

## Demo routes: rebuilt versus downloaded

The downloaded GPX files were found in `~/Downloads` and copied to `demo-data/`. I also rebuilt both routes from the official trail fixture (shortest path on the trail graph, start and finish snapped within 1 m, segments chained in direction, single track each) into `demo-data/rebuilt/`.

| File | Downloaded length | Rebuilt length | Start gap | Finish gap |
| --- | ---: | ---: | ---: | ---: |
| route_A_fast_money.gpx | 1.845 km | 1.845 km | 0 m | 0 m |
| route_B_easy_money.gpx | 2.956 km | 2.956 km | 0 m | 0 m |

Result: the downloaded files match the rebuilt routes (required: start and finish within 5 m, similar length). The demo uses the downloaded files. Point counts differ (82 and 193 downloaded, 82 and 195 rebuilt) because the rebuilt files keep each trail's own vertices, but the geometry and length agree.

## Property-based and unit tests

- **Reversal invariance** (fast-check, 60 random routes): reversing a route gives the same objectids and distances within Â±0.5 m.
- **No phantom connector**: a feature placed at the midpoint of the gap between two segments does not match when it is more than 50 m from both (80 random layouts). The same points as one track do match, which shows the test is meaningful.
- **Dedup**: a feature near two touching segments appears once, at its minimum distance.
- **Distance sanity**: moving a feature farther from the route never decreases its distance (100 random cases).
- **GPX parser**: multiple `<trk>` and `<trkseg>` kept separate; invalid input gives readable errors; the downloaded demo files parse to 82 and 193 points.
- **Severity**: shafts â†’ tier 1, adit â†’ tier 2, prospect pit â†’ tier 3, other â†’ tier 4. Bands: <10 m, 10â€“25 m, 25â€“50 m.
- **Fixtures**: every recorded fixture has a `.meta.json` sidecar with the query URL, capture time, and a feature count that matches the file.

## Browser click-through (Playwright)

One test walks all six screens with the demo data (`tests/e2e/screens.spec.ts`):

1. **Home**: hero and demo button visible.
2. **Route Check**: summary cards show "1 shaft" for Route A and the honest sentence. Clicking the feature shows the trace sentence, the USGS source-record link (objectid 202224), and the *Open original map* link. Route B shows the explicit zero result. The satellite toggle shows *Satellite view (context only, not verification)*. The share link is produced.
3. **Compare**: *Same start & finish*; "Route A: 1 recorded mine shaft 4 m from the trail." and "Route B: none."
4. **Area Scan**: 14 names, 13 with features, Easy Money Trail in the table.
5. **Report**: opened from the share link in a fresh browser context (no session storage). Shows the feature sentence and *Built by Neeraj Kumar*.
6. **Method & Limits**: headings present.
7. **Mobile** (390 px wide): Route Check renders (screenshot saved).

Console and page errors: none. The screenshot run also caught and fixed three real defects: MapLibre's worker was not found under Next's bundling (now served from `public/`), the map container collapsed to 0 px because MapLibre sets its own `position: relative` (now sized by a wrapper), and the canvas did not resize after layout (now a ResizeObserver).

Screenshots: `docs/screenshots/` (01 landing, 02 route check, 03 satellite, 04 compare, 05 area scan, 06 report, 07 method, 08 mobile route check).

## Live USGS checks (run on this machine)

- Mines query, Central City bbox: 1,618 features across 4 types (Mine Shaft 1,026; Adit 188; Prospect Pit 402; Mine 2). Recorded in `fixtures/mines_centralcity_bbox.json`.
- Trails query, layer 37, same bbox: 45 path records, 14 distinct names. Recorded in `fixtures/trails_centralcity_bbox.json`.
- Source-record URL for objectid 202224: HTTP 200.
- Historical-map lookup for objectid 202224: TNM Access returned the 1972 Central City 1:24,000 sheet whose file name contains scan id 232523. The sheet URL returned HTTP 200.

## Known gaps and deviations

- **Historical-map links are only partly verified.** The lookup is tested end to end for objectid 202224 and the sheet URL was checked with HTTP 200. I did not check every sheet link the app can produce. Links are built only from the TNM index's own URLs; a feature with no matching sheet shows the source record only.
- **Feature popup**: clicking a feature on the map selects it and the detail panel (trace fields and links) updates. I did not add a separate MapLibre popup bubble.
- **PDF**: *Download PDF* uses the browser's print dialog ("Save as PDF"). The app does not generate a PDF file itself.
- **Area Scan custom areas** are limited to about 1Â° across, because the API caps each query.
- **Deployment** has not been done: Vercel needs your login (`npx vercel login`, then `npx vercel --prod`).
- **Vitest config warning**: a harmless Vite notice about the config format in `vitest.config.ts`.

## Kiro additions (safer alternative, MCP, hooks)

- `npm run test`: 36 of 36 pass across 7 files. The 5 new tests are in `tests/alternatives/`: Route A acceptance (Easy Money-length alternative, 0 features, same ends), a no-network case on a real trail subset, and two property tests on the real trail graph (same ends within 30 m; never more tier 1 features than the original).
- Route A alternatives on the real fixtures: Alternative 1, 2.493 km, 0 features; Alternative 2, 2.955 km (Easy Money path), 0 features. Both start and finish at the original ends (0 m gap).
- `npx playwright test`: pass, including a Find alternatives click on Route Check (screenshot `docs/screenshots/09-safer-alternative.png`).
- MCP verifier (`scripts/mcp-verify.mts`, live USGS data over stdio): 12 of 12 checks pass. Results in `docs/kiro-mcp-check.md`.
- `npm run check:wording`: passes on 53 files. Two banned phrases in UI text were rewritten ("whether it is open", "not a verified site").
- `npm run fixtures`: counts unchanged today (1,618 mines; 14 trail names). Only the capture timestamps in the `.meta.json` sidecars moved.
- Lint: zero errors, zero warnings. Build: pass.

## Kiro addition (trail crossings)

- `npm run test`: 49 of 49 pass across 8 files. The 13 new tests are in `tests/alternatives/trail-crossings.test.ts`: acceptance on the real demo GPX pair (Routes A and B cross mid-segment once; the split graph has a node at the crossing, four edges, lengths preserved and coordinates reconstructed), Central City acceptance (Easy Money still returned, Route A risk 1, Summit-only no-network, graph unchanged), the risk-union check, and seven fast-check properties over random real subsets (length ±0.5 m, reconstruction, intersection dedupe, endpoint survival, route preservation, alternative guarantees).
- Finding, investigated per the data rules: the 14 official Central City trails have **zero mid-segment crossings**; all 29 accepted intersection points are shared endpoints. The rebuilt graph is identical to the old one (36 nodes / 45 edges), so the recorded alternatives are unchanged (Alternative 1, 2.493 km; Alternative 2, 2.955 km) and no new alternative appears. No expected number moved; nothing needed re-acceptance.
- The splitter itself is exercised on real data via the demo GPX pair (they genuinely cross mid-segment) and by the property tests over subsets that mix the real routes with the real trails.
- Live verification through the usgs-mcp tools (`scripts/verify-trail-crossings.mts`, results in `docs/trail-crossings-verification.md`): Route A 1 shaft (objectid 202224, 3.51 m), Route B 0, area 13 of 14 trails, Easy Money alternative unchanged, live mines 1618, live trail names 14.
- `npm run build`: pass. `npm run lint`: zero errors, zero warnings. `npm run check:wording`: passes on 54 files.