# Ghost Shafts: test report

Run date: 2026-12-03 · Machine: Windows 11 Home (10.0.26300) · Node 24.20.0 · npm 11.19.0 · Chromium (Playwright)

## Summary

| Check | Command | Result |
| --- | --- | --- |
| Production build | `npm run build` | **Pass** (all screens and API routes compiled) |
| Unit, property-based and real-data acceptance tests | `npm run test` | **64 / 64 pass** (13 files) |
| Lint | `npm run lint` | **Pass**, 0 errors, 0 warnings |
| Type check | `npx tsc --noEmit` | **Pass** |
| User-facing wording | `npm run check:wording` | **Pass** (63 files) |
| Browser journeys and screens | `npx playwright test` | **Pass**, 3 / 3: judge journey with WebGL, judge journey with WebGL disabled (SVG fallback), six-screen click-through. No console or page errors. |

## Judge journey (new in this run)

Two journeys in `tests/e2e/judge-journey-gl.spec.ts` and `tests/e2e/judge-journey-nogl.spec.ts`, sharing the steps in `tests/e2e/journey.ts`:

1. Landing → "Compare the Central City routes" → `/compare`. The headline reads "Same start and finish. The shorter ride passes 4 m from a Mine Shaft recorded on the USGS Central City 1972 map."
2. The map surface matches the mode under test. With WebGL: no `svg-map` in the DOM. Without WebGL: `svg-map` is shown and the page has no `<canvas>`.
3. Click the recorded shaft in the route card. The evidence note names "4 m from Route A", and the "4 m" label is shown. Without WebGL, the `evidence-line` is drawn in the SVG.
4. "Create shareable report" → `/report#z=…`. The permalink is opened in a fresh browser context with no session or local storage.
5. The report shows the headline, the link to USGS source record 202224 (`objectid=202224`), the data-check line "USGS mine data queried …", and "Built by Neeraj Kumar". Without WebGL, the report also renders `svg-map`.

The WebGL run asserts that the MapLibre path was taken. The no-WebGL run stubs `getContext` for `webgl`, `webgl2` and `experimental-webgl` to return `null`, so the probe in `src/lib/client/webgl2.ts` fails and `MapSurface` renders the SVG fallback.

Screenshots written by these runs: `docs/screenshots/10-gl-compare-evidence.png`, `10-gl-report.png`, `12-nogl-compare.png`, `12-nogl-compare-evidence.png`, `12-nogl-report.png`.

## Real-data acceptance numbers

Inputs: `demo-data/route_A_fast_money.gpx`, `demo-data/route_B_easy_money.gpx`, and the recorded USGS fixtures in `fixtures/` (captured 2026-12-02, query URLs in the `.meta.json` sidecars).

| Requirement | Expected | Actual | Status |
| --- | --- | --- | --- |
| Route A matches | exactly 1 feature | 1 feature | Pass |
| Route A feature | objectid 202224, Mine Shaft, Central City 1972 | objectid 202224, Mine Shaft, Central City 1972 | Pass |
| Route A distance | 4 m (±1) | 3.51 m (shown as 4 m) | Pass |
| Route A length | ≈ 1.85 km | 1.845 km (shown as 1.85 km) | Pass |
| Route B matches | 0 | 0 | Pass |
| Route B length | ≈ 2.96 km | 2.956 km (shown as 2.96 km) | Pass |
| Same start & finish | true | true (start gap 0 m, finish gap 0 m) | Pass |
| Area scan: distinct trail names | 14 | 14 | Pass |
| Area scan: names with ≥1 feature within 50 m | 13 | 13 | Pass |
| Easy Money Trail | the clean one (0) | 0 | Pass |

Note on distance display: the engine keeps two decimals (3.51 m). The UI and the sentence show whole metres. The test asserts the acceptance value with the ±1 m tolerance.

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

Total: 14 names, 13 with a feature.

## Demo routes: rebuilt versus downloaded

The downloaded GPX files were found in `~/Downloads` and copied to `demo-data/`. Both routes were also rebuilt from the official trail fixture (shortest path on the trail graph, start and finish snapped within 1 m, segments chained in direction, single track each) into `demo-data/rebuilt/`.

| File | Downloaded length | Rebuilt length | Start gap | Finish gap |
| --- | ---: | ---: | ---: | ---: |
| route_A_fast_money.gpx | 1.845 km | 1.845 km | 0 m | 0 m |
| route_B_easy_money.gpx | 2.956 km | 2.956 km | 0 m | 0 m |

Result: the downloaded files match the rebuilt routes (required: start and finish within 5 m, similar length). The demo uses the downloaded files. Point counts differ (82 and 193 downloaded, 82 and 195 rebuilt) because the rebuilt files keep each trail's own vertices, but the geometry and length agree.

## Property-based and unit tests

- **Headline reflects engine outputs** (`tests/engine/headline.test.ts`, fast-check): the comparison sentence substitutes lengths, counts, distance, type, map name and date from its input, and changing one input changes the output. The module source contains no hard-coded route facts.
- **SVG projection round trip** (`tests/engine/svg-project.test.ts`): `unproject(project(p))` returns the input within 1e-6°, the fit uses one uniform scale, and the scale bar lands between 60 and 140 px.
- **Nearest point on segments** (`tests/engine/nearest-point.test.ts`): the drawn evidence distance agrees with `pointToSegmentsMeters` within 0.01 m, and the returned point lies on a segment.
- **Card lines** (`tests/engine/card-lines.test.ts`): stat line, proximity line and tier breakdown carry the right numbers and pluralisation.
- **Zero-result wording** (`tests/engine/zero-result.test.ts`): every route with no matches summarises to "0 records within 50 m in the USGS dataset. This does not mean there are no mines.", and the Compare and Route Check paths import that one constant.
- **Reversal invariance** (fast-check, 60 random routes): reversing a route gives the same objectids and distances within ±0.5 m.
- **No phantom connector**: a feature at the midpoint of a gap between two segments does not match when it is more than 50 m from both (80 random layouts).
- **Dedup**: a feature near two touching segments appears once, at its minimum distance.
- **Distance sanity**: moving a feature farther from the route never decreases its distance (100 random cases).
- **GPX parser**: multiple `<trk>` and `<trkseg>` kept separate; invalid input gives readable errors; the downloaded demo files parse to 82 and 193 points.
- **Severity**: shafts → tier 1, adit → tier 2, prospect pit → tier 3, other → tier 4. Bands: <10 m, 10–25 m, 25–50 m.
- **Fixtures**: every recorded fixture has a `.meta.json` sidecar with the query URL, capture time, and a feature count that matches the file.
- **Trail crossings** (`tests/alternatives/trail-crossings.test.ts`): acceptance on the real demo GPX pair, Central City acceptance, and seven fast-check properties over random real subsets (length ±0.5 m, reconstruction, intersection dedupe, endpoint survival, route preservation, alternative guarantees).
- **Safer Alternative** (`tests/alternatives/`): Route A acceptance (Easy Money-length alternative, 0 features, same ends), a no-network case, and two property tests on the real trail graph.

## Browser click-through (Playwright)

`tests/e2e/screens.spec.ts` walks the screens with the demo data:

1. **Home**: hero and "Compare the Central City routes" button visible.
2. **Route Check**: summary cards show "1 shaft" for Route A and the honest sentence. Clicking the feature shows the trace sentence, the USGS source-record link (objectid 202224), and the *Open original map* link. Route B shows the explicit zero result. The satellite toggle shows *Satellite view (context only, not verification)*. The share link is produced.
3. **Safer Alternative**: Find alternatives gives Alternative 1 (0 features, same ends) and the zero-result wording.
4. **Compare**: "Same start and finish." and the headline sentence; Route A card "1.85 km · 1 recorded shaft" with "4 m from the route · Central City 1972 (1:24000) · condition today unknown"; Route B card "2.96 km · 0 recorded features".
5. **Area Scan**: 14 names, 13 with features, Easy Money Trail in the table.
6. **Report**: opened from the share link in a fresh browser context. Shows the feature sentence and "Built by Neeraj Kumar".
7. **Method & Limits**: headings present.
8. **Mobile** (390 px wide): Route Check renders.

Console and page errors: none.

Fixes found while running the journeys in this pass:

- Route card tier breakdown read "1 shafts"; it now uses the pluralised noun ("1 shaft").
- "View USGS record" and "Open … map" links ended in a stray " ?"; removed.
- Report "Copy link" fallback targeted an input that exists only on Route Check; it now copies from a temporary textarea.
- Six source files had cp1252 bytes where UTF-8 `·` belonged, which broke the production build; re-encoded.

## Screenshots

`docs/screenshots/`: 01 landing, 02 route check, 03 satellite, 04 compare, 05 area scan, 06 report, 07 method, 08 mobile route check, 09 safer alternative, 10-gl-compare-evidence, 10-gl-report, 12-nogl-compare, 12-nogl-compare-evidence, 12-nogl-report.

The full-page captures show the sticky site header over the map at the top of the page. This is a capture artifact of full-page screenshots, not a layout bug.

## Live USGS checks (run on this machine)

- Mines query, Central City bbox: 1,618 features across 4 types (Mine Shaft 1,026; Adit 188; Prospect Pit 402; Mine 2). Recorded in `fixtures/mines_centralcity_bbox.json`.
- Trails query, layer 37, same bbox: 45 path records, 14 distinct names. Recorded in `fixtures/trails_centralcity_bbox.json`.
- Source-record URL for objectid 202224: HTTP 200.
- Historical-map lookup for objectid 202224: TNM Access returned the 1972 Central City 1:24,000 sheet whose file name contains scan id 232523. The sheet URL returned HTTP 200.
- Trail-crossing verification through the usgs-mcp tools (`scripts/verify-trail-crossings.mts`, results in `docs/trail-crossings-verification.md`): Route A 1 shaft (objectid 202224, 3.51 m), Route B 0, area 13 of 14 trails, Easy Money alternative unchanged.
- MCP verifier (`scripts/mcp-verify.mts`, live USGS data over stdio): 12 of 12 checks pass. Results in `docs/kiro-mcp-check.md`.

## Bug caught by property testing

- **What happened.** During the trail-crossings work in Kiro, property testing showed that consecutive GPS vertices about 0.14 m apart were being collapsed by a 0.5 m "duplicate boundary" tolerance in the splitter. The Kiro session's own test output reports `min consecutive distance: 0.140`, and its final summary records the fix: boundary duplicates are now exact-equality matches only (`src/lib/engine/split-at-intersections.ts`, `emit`).
- **Guard.** The reconstruction property test (`tests/alternatives/trail-crossings.test.ts`, "the split pieces reconstruct the original route coordinates", and P2) checks that the split pieces rebuild every original vertex on the real Central City trails and demo GPX pair. To confirm it guards the bug, the 0.5 m tolerance was reintroduced temporarily: seven real-data tests failed, including the reconstruction test. The fixed code was then restored.
- **Limit.** No vertex pair at 0.13–0.15 m exists in the recorded trail fixtures or the demo GPX files (the closest real pair is 0.112 m, Chase Gulch Road). The guard therefore works on real data in general, not on a fixture that holds a 0.14 m pair.

## Known gaps and deviations

- **Historical-map links are only partly verified.** The lookup is tested end to end for objectid 202224, and that sheet URL was checked with HTTP 200. Other sheet links the app can produce were not checked one by one. Links are built only from the TNM index's own URLs; a feature with no matching sheet shows the source record only.
- **Feature popup**: clicking a feature on the map selects it, and the detail panel updates. There is no separate MapLibre popup bubble.
- **PDF**: *Print / Save PDF* uses the browser's print dialog. The app does not generate a PDF file itself.
- **Area Scan custom areas** are limited to about 1° across, because the API caps each query.
- **Deployment** has not been done: Vercel needs your login (`npx vercel login`, then `npx vercel --prod`).
- **Vitest config warning**: a harmless Vite notice about the config format in `vitest.config.ts`.
- **Clipboard fallback** in the report has been checked by reading the code only; no test exercises a browser without the Clipboard API.
