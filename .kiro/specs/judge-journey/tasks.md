# Implementation Plan: judge-journey

## Overview

Implement the judge journey: a WebGL2 probe plus SVG fallback map behind a MapSurface abstraction, a landing entry straight to `/compare`, a redesigned Compare page driven by a pure `comparisonHeadline` engine function with inspectable 4 m proximity evidence, and a permalinked Report payoff. All new map/label math lives in pure modules (`src/lib/svg/project.ts`, `src/lib/engine/geo.ts` addition, `src/lib/engine/headline.ts`, `src/lib/client/webgl2.ts`) so it is property-tested; rendering and journey behavior are verified by Playwright journeys with and without WebGL. The stack is the existing Next.js 16 / TypeScript / React 19 codebase; tests use vitest + fast-check and Playwright.

## Tasks

- [x] 1. Pure modules: SVG projection, nearest-segment-point, WebGL2 probe, comparison headline
  - [x] 1.1 Create `src/lib/svg/project.ts` (pure, no React)
    - Implement `Planar`, `project(lon, lat, origin)`, `unproject(p, origin)` using the equirectangular tangent-at-midLat math from the design (R = 6,371,008.8; x scaled by cos(midLat), y grows downward)
    - Implement `fitTransform(bboxM, viewBox)` returning a single uniform `scale = min((w−2·pad)/bboxW, (h−2·pad)/bboxH)` with centered `ox/oy` (no axis distortion)
    - Implement `niceScaleBarM(pxPerMetre, targetPx)` choosing from 25/50/100/200/500 m so the pixel length lands between ~60 and ~140 px
    - Export interfaces `Planar` and `Fit` as specified in design §3
    - _Requirements: 1.4, 6.4_

  - [x] 1.2 Add `nearestPointOnSegments` to `src/lib/engine/geo.ts`
    - Add `NearestPoint { point: [number, number]; distanceM: number; segmentIndex: number }`
    - Loop `TrackSegment[]` with the same prefilter pattern as `pointToSegmentsMeters`, use turf `nearestPointOnLine`, keep the minimum
    - Guard the empty-segments case (caller treats null); distances must agree with `pointToSegmentsMeters` within 0.01 m
    - _Requirements: 4.2, 4.4, 6.5_

  - [x] 1.3 Create `src/lib/client/webgl2.ts` (client-only probe)
    - `hasWebGL2()`: try `document.createElement("canvas").getContext("webgl2")` in try/catch, memoize the boolean result in a module variable; `null` or throw → false
    - No side effects at import time (safe for SSR)
    - _Requirements: 1.1, 1.2_

  - [x] 1.4 Create `src/lib/engine/headline.ts` (pure)
    - Implement `HeadlineInput`, `RouteSide`, `Headline`, and `comparisonHeadline(input)` per design §5: same/different-ends clause from `sameStartFinish` gaps, shorter-vs-longer nearest-shaft clause driven by `lengthKm` comparison, both/none-tier-1 branches, `support` sentence with plural `tierNoun`
    - All values (lengths, counts, distance, `ftr_type`, `topo_name`, `topo_date`, `topo_scale`) substituted from input; no literal "4 m", "1.85", "202224", or "Central City 1972" in the module source
    - _Requirements: 3.1, 3.2, 3.3, 6.3_

- [x] 2. Property tests for the pure modules
  - [x]* 2.1 Write `tests/engine/svg-project.test.ts`
    - **Property 2: SVG projection round trip** — for arbitrary coordinate lists within the Colorado bbox and arbitrary origins, `unproject(project(p))` reproduces `[lon, lat]` within 1e-6 degrees; `fitTransform` uses one uniform scale (distance ratios preserved)
    - Also cover `niceScaleBarM` output landing in the 60–140 px equivalent band
    - fast-check, `numRuns: 100`, tagged `// Feature: judge-journey, Property 2: SVG projection round trip`
    - **Validates: Requirements 1.4, 6.4**

  - [x]* 2.2 Write `tests/engine/nearest-point.test.ts`
    - **Property 3: Drawn evidence distance equals engine distance** — for arbitrary feature points and segment sets, `|nearestPointOnSegments(...).distanceM − pointToSegmentsMeters(...)| ≤ 0.01 m` and the returned point lies on a segment
    - fast-check, `numRuns: 100`, tagged with Property 3
    - **Validates: Requirements 4.2, 4.4, 6.5**

  - [x]* 2.3 Write `tests/engine/headline.test.ts`
    - **Property 1: Headline reflects engine outputs** — for generated `HeadlineInput`s, output contains substituted values and takes the correct branch; mutating exactly one field (lengthKm, matchCount, nearest distance, topo_name) changes headline or support; also assert the module source contains no hard-coded "4 m", "1.85", "202224", "Central City 1972" (literal scan, Requirement 6.3 unit test)
    - fast-check, `numRuns: 100`, tagged with Property 1
    - **Validates: Requirements 3.1, 3.2, 3.3, 6.3**

- [x] 3. Checkpoint - Pure module tests pass
  - Run `npx vitest run tests/engine/svg-project.test.ts tests/engine/nearest-point.test.ts tests/engine/headline.test.ts` — all pass; ask the user if questions arise.

- [x] 4. MapSurface component with GlMap/SVG swap
  - [x] 4.1 Extend `src/components/map/gl-map.tsx` with `onInitError` and evidence overlay
    - Add `onInitError?: () => void` to `GlMapProps`; in the map-creation effect, listen `m.on("error", …)` and call `onInitError()` + `m.remove()` when the GL context never reaches `load`
    - Add `evidence?: Evidence | null` prop: GeoJSON source `evidence` with the `point → nearest` LineString in the evidence colour, a highlighted point circle, and a DOM `Marker` at the midpoint showing the rounded distance label ("4 m"); updating the source replaces the previous evidence line (one at a time)
    - _Requirements: 1.1, 4.1, 4.2, 4.7_

  - [x] 4.2 Create `src/components/map/svg-map.tsx`
    - Render a single `<svg>` filling the container: route polylines as `<path>` in `MapLine.color`, shared start/finish markers, amber `<circle>` + halo per tier-1 `MapPoint` (Shaft_Marker), scale bar from `niceScaleBarM`, attribution `<text>` ("USGS Mine Symbols · USGS Historical Topographic Maps")
    - Evidence line, highlight ring, and distance `<text>` label identical in meaning to the GL overlay; shaft markers are `<g role="button" tabindex="0">` with keyboard activation calling `onPointClick`
    - Consume the identical `MapLine.parts` / `MapPoint` coordinates as GlMap through `project → fitTransform`
    - `role="img"` + `aria-label` from props
    - _Requirements: 1.3, 1.4, 1.5, 4.1, 4.2, 4.5, 4.7_

  - [x] 4.3 Create `src/components/map/map-surface.tsx`
    - `MapSurfaceProps extends Omit<GlMapProps, "onPointClick">` plus `markers?: MapPoint[]`, `evidence?: Evidence | null`, `onPointClick?: (id: number) => void`; export `Evidence` and `MapMode` types
    - `mode: "probing" | "gl" | "svg"`; on mount run `hasWebGL2()`; render GlMap with `onInitError` wiring that flips to `mode: "svg"`; keep the fixed height `className` slot identical either way; SSR/hydration-safe (server renders default gl path, probe decides post-hydration)
    - _Requirements: 1.1, 1.2, 1.5_

  - [x] 4.4 Swap GlMap usages for MapSurface in existing pages
    - Update `src/app/area/area-view.tsx`, `src/app/check/check-view.tsx`, and any other direct GlMap consumer (grep `gl-map` imports) to use MapSurface with the same lines/points/fit props, so Route Check and Area Scan keep working
    - Verify each page still renders and points are clickable
    - _Requirements: 1.5_

  - [x] 4.5 Extract shared topo-sheet hook into `src/lib/client/topo-sheet.ts`
    - Move `useTopoSheet` out of `src/components/feature-detail.tsx` so Compare and Report can reuse the scanid → scanned-map URL resolution (via `/api/topo-lookup`), with the same none/error fallback states
    - _Requirements: 3.8_

- [x] 5. Checkpoint - Map surface works in both modes
  - Run `npm run build` and open `/check` with and without WebGL2 (browser flag) to confirm both renderers; ask the user if questions arise.

- [x] 6. Landing entry to Compare
  - [x] 6.1 Edit `src/app/landing-view.tsx`
    - `tryDemo`: `setRoutes(await loadDemoRoutes())` then `router.push("/compare")` (not `/check`)
    - Primary button "Compare the Central City routes", size `lg`, the only filled primary button in the hero
    - Keep the existing `setError` state and stay on `/` when the demo GPX fetch fails, button re-enabled
    - _Requirements: 2.1, 2.2, 2.3_

- [x] 7. Compare page redesign
  - [x] 7.1 Create `src/components/route-card.tsx` (new card layout)
    - Route name + colour dot; stat line as the largest text: `"{lengthKm} km · {count} recorded {noun}"` with `tierNoun` plural (or "features" when no tier-1); demo: "1.85 km · 1 recorded shaft" / "2.96 km · 0 recorded features"
    - Proximity line (only on the card holding the nearest tier-1): `"{distanceM} m from the route · {topo_name} {topo_date} (1:{topo_scale}) · condition today unknown"`
    - Compact tier breakdown: non-zero tier counts with tier nouns only, replacing the T1–T4 counter grid
    - _Requirements: 3.5, 3.6, 3.7_

  - [x] 7.2 Rewrite `src/app/compare/compare-view.tsx`
    - Top to bottom: full-width `MapSurface` (h-[420px]) with both routes in ROUTE_HEX, shared start/finish markers, amber Shaft_Markers, `evidence` from the selected feature; headline block (`comparisonHeadline(...).headline` large, `support` muted); `md:grid-cols-2` route cards; ranked `FeatureList` with `onSelect` → `selected`, evidence via `nearestPointOnSegments` on the affected route's segments (useMemo per design)
    - Actions: "View USGS record {objectid}" (existing `MINE_RECORD_HTML`), "Open {topo_date} map" (`useTopoSheet`), "Create shareable report" → `router.push("/report#z=" + encodeRoutes(pair))`
    - Keep existing loading/ErrorBlock/retry states; headline renders only when `state.status === "ok"`; preserve dark identity (charcoal, ROUTE_HEX, amber)
    - _Requirements: 3.1, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10_

  - [x] 7.3 Wire feature selection and evidence in `src/app/check/check-view.tsx`
    - Clicking a matched feature in the Route Check list highlights the recorded point and draws the shortest evidence line with distance label through MapSurface; selecting another feature or clearing replaces the single line
    - Detail panel shows topo name/year/scale (1:24,000 form), `objectid`, USGS record link, scanned map link
    - _Requirements: 4.1, 4.3, 4.7_

  - [x] 7.4 Amend zero-result wording
    - `NO_FEATURES_TEXT` in `src/lib/engine/summary.ts` (and/or `src/components/ui-states.tsx` `ZeroResult`) becomes: "0 records within 50 m in the USGS dataset. This does not mean there are no mines." — rendered on Compare and Report; run `npm run check:wording` to confirm no banned phrases
    - _Requirements: 4.6_

  - [x]* 7.5 Write `tests/engine/card-lines.test.ts` and `tests/engine/zero-result.test.ts`
    - **Property 4: Stat line is complete and correctly pluralized** and **Property 5: Proximity line carries full source metadata** — over generated summaries/matches: stat line contains lengthKm, total count, correct plural, no zero-tier counts; proximity line contains rounded `distanceM`, `topo_name`, `topo_date`, `1:topo_scale`, "condition today unknown" in order
    - **Property 6: Zero-result wording is uniform** (example test): both Compare and Report paths render the amended constant exactly
    - fast-check, `numRuns: 100`, tagged with Properties 4, 5, 6
    - **Validates: Requirements 3.5, 3.6, 3.7, 4.6**

- [x] 8. Checkpoint - Compare and Check pages functional
  - Run `npx vitest run` and `npm run build`; manually load `/compare` with the demo pair and click a tier-1 feature to confirm the evidence line and label; ask the user if questions arise.

- [x] 9. Report payoff
  - [x] 9.1 Edit `src/app/report/report-view.tsx`
    - Replace direct GlMap with MapSurface (SVG fallback falls out)
    - Insert the headline block (same `comparisonHeadline` from decoded routes' matches) above the map; keep the existing hash decode (`readPayloadFromHash`/`decodeRoutes`) and re-query USGS on mount
    - Add "Copy link" (`navigator.clipboard.writeText(window.location.href)` with "Link copied" confirmation; readonly-input fallback when the Clipboard API is unavailable), the Data_Check_Date as a labelled row ("USGS mine data queried {fetchedAt}") in the Data sources card, and a "Built by Neeraj Kumar" footer
    - Print styles: exclude Copy link / action bar via `no-print`, lay out map/SVG, headline, feature lists, method, and attribution as printable cards; keep the broken-link state unchanged
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7_

- [x] 10. Playwright journeys
  - [x] 10.1 Add `tests/e2e/judge-journey-gl.spec.ts`
    - WebGL enabled: landing button → `/compare` → headline visible with substituted values → click tier-1 feature → evidence line + "4 m" label visible → "Create shareable report" → report headline, features, method, data-check date, "Built by Neeraj Kumar" visible → copy link confirms (grant clipboard permission)
    - Runs against `npm run start` on port 3123 per `playwright.config.ts`
    - _Requirements: 6.1, 5.1, 5.2_

  - [x] 10.2 Add `tests/e2e/judge-journey-nogl.spec.ts`
    - Same journey with an init script returning `null` from `HTMLCanvasElement.prototype.getContext` for webgl/webgl2: assert the SVG map renders, no mapping `<canvas>` in the DOM, evidence line and label visible in SVG, report reopens in a fresh context from the captured permalink and renders with the SVG map
    - _Requirements: 1.6, 6.2_

  - [x] 10.3 Re-run existing suites
    - `npx playwright test` runs `screens.spec.ts` plus both new journeys; all pre-existing vitest suites under `tests/engine`, `tests/acceptance`, `tests/alternatives` still pass
    - _Requirements: 1.7, 6.6_

- [x] 11. Quality gates and documentation
  - [x] 11.1 Run all gates and fix failures
    - `npm run test`, `npm run build`, `npm run lint`, `npm run check:wording` — all green; fix any regressions the new strings/components introduce
    - _Requirements: 6.6_

  - [x] 11.2 Update docs and screenshots
    - Refresh `docs/screenshots/` with current screenshots: new landing, compare (WebGL), compare (SVG fallback), evidence inspection, report (add a `screens:nogl` capture or dedicated spec writing to `docs/screenshots/`)
    - Update `TEST_REPORT.md` recording the new and re-run suites; describe automated verification only — grep the docs for "user test(ed|ing)"-style claims and remove any found
    - _Requirements: 6.7, 6.8_

- [x] 12. Final checkpoint - All gates green
  - Ensure `npm run test`, `npm run build`, `npm run lint`, `npm run check:wording` and `npx playwright test` all pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP; the Playwright journeys (10.1–10.3) are left mandatory because Requirements 6.1 and 6.2 make them acceptance criteria
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests (fast-check, 100 runs minimum) cover the pure modules; Playwright journeys cover rendering and the WebGL/SVG swap
- The implementation language is TypeScript (Next.js 16 / React 19), matching the design's concrete code

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3", "1.4"] },
    { "id": 1, "tasks": ["2.1", "2.2", "2.3"] },
    { "id": 2, "tasks": ["3"] },
    { "id": 3, "tasks": ["4.1", "4.2"] },
    { "id": 4, "tasks": ["4.3", "4.5"] },
    { "id": 5, "tasks": ["4.4", "6.1"] },
    { "id": 6, "tasks": ["5"] },
    { "id": 7, "tasks": ["7.1"] },
    { "id": 8, "tasks": ["7.2", "7.3", "7.4"] },
    { "id": 9, "tasks": ["7.5", "8"] },
    { "id": 10, "tasks": ["9.1"] },
    { "id": 11, "tasks": ["10.1", "10.2"] },
    { "id": 12, "tasks": ["10.3"] },
    { "id": 13, "tasks": ["11.1"] },
    { "id": 14, "tasks": ["11.2"] },
    { "id": 15, "tasks": ["12"] }
  ]
}
```



