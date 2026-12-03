# Ghost Shafts

**Old maps remember what trails forget.**

Ghost Shafts checks a hiking or mountain-biking route against the USGS database of mine features digitized from historical topographic maps (1886–2006). It lists each recorded feature within 50 m of the route, ranked by severity, and links every feature to its USGS source record. You can compare two routes side by side, scan every official trail in an area, and share a report.

Built by Neeraj Kumar.

## What it does

| Screen | What you get |
| --- | --- |
| **Home** | Hero, a short honest explanation, *Try the Central City demo*, and a multi-file GPX drop zone. |
| **Route Check** | Map with routes in distinct colours and severity-coloured feature markers with distance labels. Map / Satellite toggle. Per-route summary cards, a ranked feature list, and a detail panel with the trace fields and links. |
| **Compare** | Two routes side by side, *Same start & finish* check (both ends within 30 m), a plain-language difference, and length difference. |
| **Area Scan** | Central City preset or a drawn rectangle. Shows total official trail names, how many have a recorded feature within 50 m, and a sortable per-trail table. |
| **Report** | Shareable page with a map snapshot, route summaries, ranked features with source links, method and limits, and data sources with query times. Share via a permalink (geometry in the URL fragment, compressed with lz-string, no database). *Download PDF* uses your browser’s print dialog. |
| **Method & Limits** | The 50 m rule, positional accuracy, condition-unknown wording, what the data excludes, and links to every source. |

Tagline: **Old maps remember what trails forget.**

## Honest limits

- A feature is listed when its **recorded map point** is within 50 m of the route. Distance is measured to that point.
- Old and small-scale maps can be tens of metres off.
- The record says what a historical map showed. **Its condition today is unknown.** Nothing in this app says a feature is open, dangerous, or verified.
- Satellite imagery is context only: *Satellite view (context only, not verification)*.
- Official trail data does not include informal paths or quarry swimming spots.
- A zero result is shown as a result: *No recorded mine features within 50 m of this route in the USGS dataset.* If USGS does not respond, the app says so and offers a retry. It never shows a silent zero.

Sentence used for every flagged feature:

> The USGS {topo_name} {topo_date} map records a {ftr_type} {N} m from this route. Its condition today is unknown.

## Data sources (no API key)

- **USGS Mine Symbols**: `https://energy.usgs.gov/arcgis/rest/services/Hosted/USMin_Symbols/FeatureServer/0`. Recorded mine, prospect, and adit points with topo name, date, scale, and scan id. Each record’s source page is `…/query?where=objectid=<id>&outFields=*&f=html`.
- **USGS National Map trails**, transportation layer 37: `https://carto.nationalmap.gov/arcgis/rest/services/transportation/MapServer/37`.
- **USGS TNM Access**, Historical Topographic Maps: `https://tnmaccess.nationalmap.gov/api/v1/products`. Used to find the scanned sheet whose file name contains the record’s scan id. If nothing matches, the app shows the source record only.
- **Basemaps**: Carto dark (© OpenStreetMap contributors, © CARTO) and Esri World Imagery (context only).

All USGS calls go through the app’s own API routes (`/api/mines`, `/api/trails`, `/api/topo-lookup`). The routes use a 15 s timeout, two retries with backoff, an in-memory LRU cache, and a file cache in development.

## Built with Kiro

I used Kiro to implement trail-crossing logic, improve the judge workflow, and add regression coverage, guided by steering docs, agent hooks, and a custom USGS MCP server.

**Written in Kiro format and then loaded and used in Kiro:**

- **Steering** (`.kiro/steering/`): `product.md` (what the app does, the honest-wording rule, limits), `tech.md` (stack, folder layout, commands, code rules), `data-rules.md` (real data only, recorded fixtures with `.meta.json` sidecars, traceability, zero results, credits). Loaded as steering so every Kiro session follows them.
- **Spec: Safer Alternative** (`.kiro/specs/safer-alternative/`): `requirements.md` in EARS form (REQ-1 to REQ-18), `design.md`, and `tasks.md`, all tasks done. The feature is in `src/lib/engine/alternatives.ts`, `src/components/alternatives-panel.tsx`, and the Route Check screen; its tests are in `tests/alternatives/`. Route A gets the Easy Money path (≈2.96 km, 0 features) on the real fixtures. The map fit fix (REQ-17: refit on route set, identity or geometry change) came from the same spec.
- **Hooks** (`.kiro/hooks/`): `engine-tests-on-save` (runs the test suite when engine code or tests change), `wording-on-save` (runs `npm run check:wording` when UI text changes), and `refresh-fixtures` (manual; runs `npm run fixtures` and shows the change in counts).
- **MCP server** (`mcp/usgs-mcp/`, registered in `.kiro/settings/mcp.json`): tools `query_mines`, `query_trails` (layers 37 and 35), `get_source_record`, `match_route`, and `scan_area`. `scripts/mcp-verify.mts` starts it over stdio and re-checks the Central City acceptance numbers; results are in `docs/kiro-mcp-check.md`.

**Bug caught by property testing (Kiro, trail-crossings work):** the splitter collapsed consecutive Route B GPS vertices 0.1402 m apart through a 0.5 m "duplicate boundary" tolerance. The fix makes boundary matches exact-equality only. The guard is the reconstruction property test in `tests/alternatives/trail-crossings.test.ts`, which fails on real Central City data when the old tolerance is put back. Details are in `TEST_REPORT.md`.

**Planned, implemented, and verified in Kiro:**

- **Spec: Trail crossings** (`.kiro/specs/trail-crossings/`): the trail graph only connected trails at shared endpoints, so Safer Alternative missed routes where trails cross mid-segment. The spec (EARS requirements, design, tasks) and the whole implementation are Kiro work: `src/lib/engine/split-at-intersections.ts` finds true line intersections with turf `lineIntersect`, snaps within 1 m, and splits trail paths; `buildTrailGraph` rebuilds the graph from the pieces with risk recomputed per edge. Property tests with fast-check (length preserved ±0.5 m, endpoints stay nodes, old routes stay reachable) plus acceptance on the real demo GPX pair are in `tests/alternatives/trail-crossings.test.ts`. The implementation was verified against live USGS data through the usgs-mcp tools (`scripts/verify-trail-crossings.mts`, results in `docs/trail-crossings-verification.md`): Route A still 1 shaft (objectid 202224, ~4 m), Route B 0, area 13 of 14 trails, and the Easy Money alternative unchanged. The Central City trails turn out to have no mid-segment crossings (all 29 junctions are shared endpoints), so no new alternative appears there; the splitter is proven on the real GPX pair. The engine test hooks ran on every save during the work.
- The judge-journey spec (requirements, design, tasks) and most of its implementation were done in Kiro; the Kiro free-tier credits ran out before the final lint fixes and end-to-end tests, which were completed outside Kiro.

_Timeline: I built the initial prototype during the Kiroween submission period. The final lint fixes and end-to-end tests were completed outside Kiro._

## Run it locally

Requirements: Node.js LTS (tested on Node 24) and npm.

```bash
npm install
npm run dev              # http://localhost:3000
```

Production build and tests:

```bash
npm run build            # must pass
npm run test             # unit, property-based and real-data acceptance tests
npm run lint
npm run start            # serves the production build on http://localhost:3000
```

Browser checks (Playwright, Chromium):

```bash
npx playwright install chromium
npx playwright test      # starts the production server on port 3123 and saves docs/screenshots
```

Refresh the recorded USGS fixtures (writes new files with capture dates in `fixtures/*.meta.json`):

```bash
npm run fixtures
```

Rebuild the Central City demo routes from official trail data and compare them with the downloaded GPX files:

```bash
npm run demo:build
npx tsx scripts/compare-demo-routes.ts
```

## Demo data

- `demo-data/route_A_fast_money.gpx` (Fast Money + Hard Money, 1.845 km)
- `demo-data/route_B_easy_money.gpx` (Easy Money, 2.956 km)

Both start at the Easy Money / Fast Money junction (39.813243, -105.514773) and finish at the Easy Money / Hard Money junction (39.812133, -105.505851), in Central City, Colorado. The same files are served from `public/demo/`. The rebuilt versions and the comparison are in `demo-data/rebuilt/`.

## Tests

- `tests/engine/*`: GPX parsing (multiple tracks and segments, no phantom connectors), severity and distance bands, compare and summary logic, and property-based tests with fast-check (reversal invariance, no phantom connector, dedup, distance monotonicity).
- `tests/acceptance/central-city.test.ts`: real-data acceptance tests against the recorded fixtures in `fixtures/`.
- `tests/alternatives/`: Safer Alternative acceptance and property tests on the real trail graph.
- `tests/e2e/screens.spec.ts`: Playwright click-through of all six screens with the demo data, the share link, the honest-wording assertions, and the console-error check.

Results are in [TEST_REPORT.md](TEST_REPORT.md).

## Project layout

```
src/lib/engine/        pure TypeScript engine: GPX, distance, matching, severity, summaries, compare
src/lib/usgs/          USGS client (timeouts, retries, cache) and ArcGIS-to-engine mapping
src/app/api/           server proxies: mines, trails, topo-lookup
src/app/               screens: /, /check, /compare, /area, /report, /method
src/components/map/    MapLibre GL wrapper (routes as MultiLineString, severity markers)
fixtures/              recorded USGS responses with .meta.json sidecars (query URL + capture time)
demo-data/             Central City demo GPX routes
docs/screenshots/      Playwright screenshots of the screens
scripts/               fixture refresh, demo route builder, route comparison
```

## Deploy (Vercel)

The app is ready to deploy. Deploying needs a Vercel login, so run these yourself:

```bash
npx vercel login
npx vercel --prod
```

No environment variables are required (see `.env.example`).

## Licence

MIT. See [LICENSE](LICENSE).
