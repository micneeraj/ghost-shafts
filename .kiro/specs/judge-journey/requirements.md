# Requirements Document

## Introduction

This feature defines the "judge journey": a judge in a fresh browser session can open the landing page, load the two Central City demo routes, read a data-driven decision on the Compare page, inspect the evidence behind a matched mine feature (including the 4 m proximity), create a shareable report, and later reopen that report from a permalink — all without any persisted storage and, critically, without WebGL2 support in the browser.

The feature spans five areas:

1. **WebGL fallback** — a static SVG map rendered from the same geometry the MapLibre map uses, so the entire journey works when WebGL2 is unavailable.
2. **Landing** — the demo Compare button becomes the primary entry point, going straight to `/compare` with both demo routes loaded.
3. **Compare redesign** — a shared map above two route cards, a headline generated from engine output, per-card distance/feature stats, compact tier breakdown, and evidence actions.
4. **Inspectable proximity** — clicking a matched feature highlights the recorded point and draws the shortest line to the nearest route segment, with a distance label and full USGS source metadata.
5. **Report payoff** — a permalinked report page (routes encoded in the URL hash, no client-side storage) with copy-link and print-to-PDF actions.

All existing behaviour (Route Check, Area Scan, Alternatives) must keep working, and the existing test suites, build, lint, and the `check:wording` wording linter must stay green.

## Glossary

- **Judge**: A first-time visitor who evaluates the app's credibility by completing the full journey (compare → inspect → report → reopen) in a fresh browser session.
- **Journey**: The end-to-end flow: landing → compare → evidence inspection → report creation → report reopening.
- **WebGL2 Failure**: MapLibre's map container failing to initialize because the browser context does not provide a working WebGL2 context (missing API, `getContext("webgl2")` returning null, context creation throwing, or hardware blocklisting).
- **SVG_Fallback_Map**: A static server- or client-rendered SVG element that draws the route polylines, shared start/finish markers, shaft markers, a scale bar, and attribution, projected from the same WGS84 route geometry used by GlMap.
- **GlMap**: The existing MapLibre GL map component (`src/components/map/gl-map.tsx`).
- **Map_Surface**: The abstraction that renders either GlMap (when WebGL2 is available) or the SVG_Fallback_Map (when not), behind one props interface (lines, points, fit bounds, labels).
- **Engine**: The pure TypeScript analysis modules under `src/lib/engine` (match, compare, summary, severity, geo, describe, wording), which produce route summaries and matched features.
- **MatchedFeature**: A USGS mine record whose recorded point lies within `MATCH_RADIUS_M` (50 m) of a route segment, carrying `distanceM`, `tier`, `band`, and USGS source fields (`objectid`, `topo_name`, `topo_date`, `topo_scale`, `scanid`).
- **Nearest_Segment_Point**: The point on the nearest route segment at the minimum distance from a MatchedFeature's recorded point; computed with the same geodesic helpers as the engine's matching logic.
- **Comparison_Headline**: The decision sentence at the top of the Compare page, assembled at runtime from engine outputs (route lengths, match counts, nearest tier-1 distance, topo map name and scale).
- **Report_Permalink**: A `/report` URL whose hash encodes both routes via the existing `share` codec (`readPayloadFromHash` / `decodeRoutes`), openable in a fresh session without any localStorage or server-side state.
- **Data_Check_Date**: The timestamp of the USGS query for the report (already captured as `state.fetchedAt` by `useMatches`), displayed as the date the data was checked.
- **Route_A / Route_B**: The two demo routes (`route_A_fast_money.gpx`, `route_B_easy_money.gpx`) that share a start and finish in Central City, Colorado.
- **Shaft_Marker**: An amber map marker at a recorded USGS mine location (tier-1 shaft or similar).
- **ROUTE_HEX**: The existing route colour palette (teal/blue route lines) in `src/lib/client/colors.ts`.
- **check:wording**: The wording linter script (`scripts/check-wording.mjs`) that must pass over all new user-facing strings.

## Requirements

### Requirement 1: WebGL2 Failure Detection and SVG Fallback

**User Story:** As a judge using a browser or device without WebGL2, I want the map to fall back to a static rendering, so that I can complete the entire journey without a GPU context.

#### Acceptance Criteria

1. WHEN the MapLibre container fails to obtain a WebGL2 context, THE Map_Surface SHALL catch the failure and render the SVG_Fallback_Map in the same layout slot, without throwing an unhandled error to the user.
2. WHEN the browser supports WebGL2, THE Map_Surface SHALL render GlMap and the SVG_Fallback_Map SHALL be absent from the DOM.
3. THE SVG_Fallback_Map SHALL draw both route polylines in the same ROUTE_HEX colours as their summary cards, the shared start and finish points, one Shaft_Marker per matched tier-1 feature in amber, a scale bar calibrated to the projection, and an attribution line for USGS and the underlying topo maps.
4. THE SVG_Fallback_Map SHALL be projected from the same route segment geometry passed to GlMap, so that route shapes, endpoints, and feature positions match the WebGL rendering for the same data.
5. WHILE the SVG_Fallback_Map is displayed, THE results panels, the Compare page, and the Report page SHALL remain fully functional (feature lists, actions, report creation, and report reopening), with no interaction requiring a WebGL context.
6. WHEN a Playwright test runs the full journey with WebGL disabled (via context option or blocklisted driver), THE journey SHALL complete: landing → compare (SVG map rendered, no `canvas` element used for mapping) → evidence inspection → report → reopen report.
7. WHEN a Playwright test runs the full journey with WebGL enabled, THE journey SHALL also complete using the MapLibre map.

### Requirement 2: Landing Page Entry to Compare

**User Story:** As a judge on the landing page, I want one primary button that loads the demo pair and shows the comparison, so that I can reach the decision in one click.

#### Acceptance Criteria

1. WHEN the judge activates the primary "Compare the Central City routes" button on the landing page, THE LandingView SHALL load both demo routes and navigate to `/compare` (not `/check`).
2. THE primary button SHALL be the visually dominant call to action on the landing hero.
3. WHEN the demo routes fail to load, THE LandingView SHALL show the existing error state and remain on the landing page.

### Requirement 3: Compare Page Redesign

**User Story:** As a judge comparing two routes, I want the decision stated up front with the evidence underneath, so that I can reach a verdict without reading documentation.

#### Acceptance Criteria

1. THE Compare page headline SHALL state the decision generated from engine outputs, in the shape of: "Same start and finish. The shorter ride passes 4 m from a mine shaft recorded on the USGS Central City 1972 map." — with route lengths, match counts, the nearest tier-1 distance, and the topo map name, year, and scale substituted from engine output, and no numbers hard-coded in the source.
2. WHERE the two routes do not share a start and finish (gap beyond `SAME_ENDS_RADIUS_M`), THE Comparison_Headline SHALL state what differs, using the `sameStartFinish` result.
3. WHEN both routes have matched features, or neither does, THE Comparison_Headline SHALL be generated from the actual counts and distances rather than assuming a single-shaft scenario.
4. THE Compare page SHALL render the shared Map_Surface (GlMap or SVG_Fallback_Map) above the two route cards, showing both route polylines in their card colours, the shared start/finish markers, and one amber Shaft_Marker per tier-1 matched feature.
5. THE largest text on each route card SHALL be a single stat line of the form "1.85 km · 1 recorded shaft" / "2.96 km · 0 recorded features", built from `RouteSummary.lengthKm` and the matched feature count, with plural forms handled by the tier noun helper.
6. THE route card of the route with the nearest recorded shaft SHALL show a proximity line of the form "4 m from the route · Central City 1972 (1:24,000) · condition today unknown", built from the nearest tier-1 match's `distanceM`, `topo_name`, `topo_date`, and `topo_scale`, followed by the condition-today-unknown caveat.
7. THE big tier-1-to-tier-4 counter grid on the route cards SHALL be replaced by a compact breakdown line listing only the non-zero tier counts with tier nouns.
8. THE Compare page SHALL expose the actions "View USGS record 202224" (linking to the USGS FeatureServer record page for the feature's `objectid`), "Open 1972 map" (linking to the scanned topo map via the feature's `scanid`), and "Create shareable report" (navigating to the report with both routes encoded).
9. THE Compare page SHALL keep the dark topo visual identity: charcoal background, teal/blue route colours from ROUTE_HEX, and amber shaft markers.
10. WHEN matched features are still loading or fail to load, THE Compare page SHALL show the existing loading and retry states instead of an empty or zero-count headline.

### Requirement 4: Inspectable Evidence and Proximity

**User Story:** As a judge, I want to click a recorded feature and see exactly where it is and how far from the route, so that I can verify the 4 m claim rather than trust it.

#### Acceptance Criteria

1. WHEN the judge clicks a matched feature in a list on the Compare or Route Check page, THE Map_Surface SHALL highlight the feature's recorded point and draw the shortest line from that point to the Nearest_Segment_Point on the affected route, in the route's colour or a distinct evidence colour.
2. WHEN the evidence line is drawn, THE Map_Surface SHALL label the line with the distance in metres (e.g. "4 m"), from the feature's `distanceM` or the equivalent recomputed shortest distance.
3. WHEN a feature is selected, THE detail panel SHALL show the topo map name, topo year, topo scale (e.g. 1:24,000), the `objectid`, and links to the USGS record page and the scanned map.
4. THE Nearest_Segment_Point computation SHALL use the same distance function as the engine's matching (`pointToSegmentsMeters`), so the drawn distance equals the reported `distanceM` within rounding.
5. WHEN the Map_Surface is the SVG_Fallback_Map, THE evidence line, highlight, and distance label SHALL render identically in SVG.
6. WHEN a route has zero matched features, THE Compare and Report pages SHALL show the existing zero-result explanation amended to read "0 records within 50 m in the USGS dataset. This does not mean there are no mines."
7. WHEN a different feature is selected or the selection is cleared, THE previous evidence line SHALL be replaced or removed so only one evidence line is visible at a time.

### Requirement 5: Report as the Payoff

**User Story:** As a judge, I want a self-contained report I can reopen from a link, so that I can verify the claims later in a fresh session.

#### Acceptance Criteria

1. WHEN the judge activates "Create shareable report" on the Compare page, THE app SHALL navigate to `/report` with both routes encoded in the URL hash via the existing share codec, requiring no server-side or client-side storage.
2. WHEN the report permalink is opened in a fresh browser session (no prior state, clean storage), THE Report page SHALL decode the routes from the hash, re-query USGS, and render the full report: both routes on the Map_Surface, the Comparison_Headline, each route's summary and matched feature list with source links, the 50 m method description, and the Data_Check_Date from the USGS query time.
3. THE Report page SHALL display "Built by Neeraj Kumar".
4. THE Report page SHALL provide a "Copy link" action that copies the current permalink to the clipboard and confirms the copy to the judge.
5. THE Report page SHALL provide a print-to-PDF action that triggers the browser print dialog, with print styles that lay out the map/SVG, headline, features, method, and attribution across printable pages.
6. WHEN WebGL2 is unavailable in the fresh session, THE report SHALL render with the SVG_Fallback_Map showing both routes, endpoints, and shaft markers.
7. WHEN the hash cannot be decoded, THE Report page SHALL show the existing broken-link state.

### Requirement 6: Verification and Quality Gates

**User Story:** As the developer, I want automated verification of the journey with and without WebGL, so that regressions in the judge path are caught before release.

#### Acceptance Criteria

1. THE test suite SHALL include a Playwright journey test with WebGL enabled that completes: landing button → `/compare` → headline visible → click a feature → evidence line visible with distance label → create report → report content rendered.
2. THE test suite SHALL include a Playwright journey test with WebGL disabled that completes the same journey against the SVG_Fallback_Map and asserts that no WebGL context is required (no mapping canvas in the DOM).
3. THE test suite SHALL include a unit test asserting the Comparison_Headline is a pure function of engine outputs (route lengths, match counts, nearest distance, topo metadata), i.e. changing the engine inputs changes the headline text, and no literal distance or count appears in the headline source.
4. THE unit tests for the SVG projection SHALL include a round-trip property: projecting route geometry to SVG coordinates and back (or comparing against a reference projection) preserves the geometry within a stated tolerance.
5. THE SVG_Fallback_Map distance/geometry calculations SHALL be property-tested where they are pure functions (e.g. nearest-point computation: for arbitrary feature and segment positions, the drawn distance equals the engine's reported distance within 0.01 m).
6. WHEN `npm run test`, `npm run build`, `npm run lint`, and `npm run check:wording` are executed, THE all SHALL pass, including all pre-existing test files.
7. THE docs/screenshots folder SHALL be updated with current screenshots of the new landing, compare (WebGL), compare (SVG fallback), evidence inspection, and report views, and TEST_REPORT.md SHALL be updated to record the new and re-run suites.
8. THE updated documentation SHALL make no claim of user testing; it SHALL describe automated verification only.

## Notes for Design

- The Map_Surface abstraction should sit behind GlMap's current props (lines, points, fitKey/fitBounds) so pages do not branch on map type; a WebGL2 capability probe (attempt `canvas.getContext("webgl2")`, plus a MapLibre `error` event listener) drives the choice.
- The existing `MatchedFeature` already carries everything the evidence panel and headline need; no USGS schema changes are expected.
- The report already reads routes from the hash; the compare action should reuse `encodeRoutes` from `src/lib/client/share`.
- Plural/noun handling should reuse `tierNoun` so wording stays consistent with the `check:wording` vocabulary.
