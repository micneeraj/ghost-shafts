# Design Document — judge-journey

## Overview

The judge journey makes the Central City comparison the app's primary story: a first-time visitor loads the demo pair from the landing page, lands on a redesigned `/compare` page whose headline is generated from engine outputs, inspects the 4 m proximity evidence by clicking a matched feature, creates a shareable report, and can reopen that report from a permalink in a fresh session — all with no client-side storage and, critically, without WebGL2: a static SVG map rendered from the same geometry replaces the MapLibre map whenever a WebGL2 context is unavailable.

The design adds three new pure modules (SVG projection, nearest-segment-point, comparison headline), one new client capability probe (WebGL2), a Map_Surface component that swaps GlMap for an SVG map behind one props interface (extended with an "evidence" overlay), a redesigned Compare page, and additive changes to the Report page. All engine matching, severity, wording and share-codec logic is reused unchanged.

### Key findings from the codebase (research summary)

- **GlMap** (`src/components/map/gl-map.tsx`) already exposes the right abstraction surface: `lines: MapLine[]`, `points: MapPoint[]`, `fitKey/fitBounds`, `onPointClick`, `ariaLabel`, `className`. Map_Surface can wrap it with these props plus a new `evidence` prop; no page needs to branch on map type.
- **Engine** (`src/lib/engine/match.ts`) computes `distanceM` via `pointToSegmentsMeters` (turf `pointToLineDistance`), but never returns *where* the nearest point is. We add `nearestPointOnSegments` to `src/lib/engine/geo.ts` using turf `nearestPointOnLine` so the drawn evidence distance equals the reported `distanceM` (requirement 4.4).
- **Share codec** (`src/lib/client/share.ts`) already provides `encodeRoutes`, `decodeRoutes`, `readPayloadFromHash`, `permalinkFor`; the Report page already decodes routes from the hash. "Create shareable report" reuses `permalinkFor`/router push with `#z=…`.
- **`useMatches`** already captures `fetchedAt` (the Data_Check_Date) and `byRoute` matches keyed by route id; the headline and cards are pure derivations of it.
- **`summarizeRoute`** already returns `lengthKm`, `counts`, `nearestTier1M`, and `traceSentence`/`tierNoun` handle the sanctioned vocabulary. The new headline and stat lines are built on these, so `check:wording` (bans "is open", "is dangerous", "verified", "exists today") stays green.
- **`useTopoSheet`** (`src/components/feature-detail.tsx`) resolves the scanned-map URL via `/api/topo-lookup` using the feature's `scanid`; the "Open 1972 map" action reuses it.
- **Report page** (`src/app/report/report-view.tsx`) already renders routes, matched features, source links, method text, and a PDF button; it hard-renders `GlMap` — it will switch to Map_Surface, gain the headline, "Copy link", the Data_Check_Date line, and "Built by Neeraj Kumar".
- **Playwright** (`playwright.config.ts`) runs one chromium project against `npm run start` on port 3123; a second WebGL-disabled journey is added in the same project with an init script that neuters `HTMLCanvasElement.prototype.getContext` for webgl/webgl2.
- **Tests**: existing vitest suites live under `tests/engine`, `tests/acceptance`, `tests/alternatives`; e2e under `tests/e2e`. `fast-check` is already a dev dependency.

## Architecture

### Component and data-flow overview

```mermaid
flowchart TD
  subgraph Pages
    L[landing-view] -->|setRoutes + push /compare| C[compare-view]
    C -->|Create shareable report: /report#z=encodeRoutes| R[report-view]
  end

  subgraph State
    RP[routes-provider] --> UM[useMatches]
    UM -->|byRoute, fetchedAt| C
    UM --> R
  end

  subgraph Engine [pure engine, src/lib/engine]
    E1[summarizeRoute] --> E2[comparisonHeadline]
    E3[nearestPointOnSegments] --> EV[evidence geometry]
  end

  subgraph Map [map layer]
    MS[MapSurface] --> W{WebGL2 probe / init error}
    W -->|ok| GL[GlMap + evidence overlay]
    W -->|fail| SV[SvgMap<br/>projection from same geometry]
  end

  C --> MS
  R --> MS
  C -.->|selected feature| EV
```

The judge journey is one unidirectional flow: landing loads the demo routes into the routes provider and navigates to `/compare`; compare derives its headline, stat lines, and actions purely from `useMatches` output; the report action encodes the routes into the URL hash; the report page decodes, re-queries USGS, and re-derives everything. No persisted storage anywhere — the hash is the only carrier of state.

### Design decisions and rationale

1. **Capability probe plus runtime error catch.** WebGL2 failure is detected two ways: a pre-mount probe (`hasWebGL2()`, an offscreen `canvas.getContext("webgl2")` attempt in try/catch) picks the renderer before mount, and a MapLibre `error` listener on the GlMap instance flips a fallback state if creation fails at runtime (hardware blocklists can pass the probe). Both paths converge on the same state: `mapMode: "gl" | "svg"`. This satisfies requirement 1.1 without ever surfacing an unhandled error.
2. **One props interface, no page branching.** Map_Surface accepts GlMap's existing props plus `evidence`; pages stay map-agnostic (requirements 1.5, 3.4).
3. **SVG projected from the same geometry.** The SVG map consumes the identical `MapLine.parts` / `MapPoint` coordinate arrays that GlMap turns into GeoJSON, so shapes and positions agree between renderers by construction (requirement 1.4). The projection is a pure module so it can be round-trip property-tested (requirement 6.4).
4. **Headline is a pure function.** `comparisonHeadline(input)` takes only engine outputs (lengths, counts, nearest tier-1 match + its topo metadata, `sameStartFinish` result) and returns strings. No page component formats numbers into the decision sentence; the unit test asserts input→output sensitivity (requirement 6.3, 3.1–3.3).
5. **Reuse, don't fork, wording.** All new sentences route through `traceSentence`/`tierNoun`/`NO_FEATURES_TEXT` vocabulary; the zero-result amendment changes the shared constant's wording once, so Compare and Report stay in sync (requirement 4.6).

## Components and Interfaces

### 1. WebGL2 capability probe — `src/lib/client/webgl2.ts` (new)

```ts
/** Client-only WebGL2 probe. Memoized; safe to call during render on the client. */
export function hasWebGL2(): boolean;
```

Implementation: `document.createElement("canvas").getContext("webgl2")` inside try/catch, returns boolean; result memoized in a module variable. `null` or a thrown error → false. Must be called only in client components (`"use client"`); server render passes `defaultMode: "gl"` and the probe decides after hydration (see MapSurface below), so SSR output is identical and hydration-safe.

### 2. Map_Surface — `src/components/map/map-surface.tsx` (new)

```ts
export interface Evidence {
  /** Recorded USGS point [lon, lat]. */
  point: [number, number];
  /** Nearest point on the affected route [lon, lat]. */
  nearest: [number, number];
  /** Label text, e.g. "4 m". */
  distanceM: number;
  color: string; // route colour or evidence colour
  /** Feature id for aria labelling. */
  objectid: number;
}

export interface MapSurfaceProps extends Omit<GlMapProps, "onPointClick"> {
  /** Shared start/finish markers rendered by both renderers. */
  markers?: MapPoint[];
  evidence?: Evidence | null;
  /** Called when a shaft marker is clicked (both renderers). */
  onPointClick?: (id: number) => void;
}
```

`MapSurface` holds `mode: "probing" | "gl" | "svg"`. On mount it runs `hasWebGL2()`; it renders `GlMap` with an added `onInitError` callback prop (new on GlMap: invoked from a `map.on("error", …)` guard when the GL context never reaches `load` — see below) and swaps to `SvgMap` on failure. The container keeps a fixed height class from `className`, so the layout slot is identical either way (requirement 1.1).

**GlMap change (minimal):** add `onInitError?: () => void` to `GlMapProps`. In the map-creation effect, listen for `m.on("error")` and, if `loaded.current === false` when an error fires, call `props.onInitError()` and `m.remove()`. Add an `evidence` layer set: a GeoJSON source `evidence` with one LineString feature (`point` → `nearest`) painted in the evidence colour, a highlighted point circle, and a MapLibre `Marker` (DOM element, styled) anchored at the midpoint showing the distance label. The previous evidence feature is replaced by updating the same source (requirement 4.7).

### 3. SVG fallback map — `src/components/map/svg-map.tsx` (new) + `src/lib/svg/project.ts` (new, pure)

`SvgMap` accepts `MapSurfaceProps` (minus `basemap`/`flyTo`/`draw` concerns it ignores) and renders a single `<svg>` filling the container:

- both route polylines as `<path>` in `MapLine.color` (ROUTE_HEX per card),
- shared start/finish markers (distinct circle glyphs, one legend),
- one amber `<circle>` + halo per tier-1 `MapPoint` ( Shaft_Marker),
- a scale bar calibrated to the projection (§ SVG projection math),
- an attribution line: "USGS Mine Symbols · USGS Historical Topographic Maps" rendered as SVG `<text>`,
- the evidence line, highlight ring, and distance `<text>` label identical in meaning to the GL overlay (requirement 4.5),
- `role="img"` + `aria-label` from props; shaft markers are `<g role="button" tabindex="0">` with keyboard activation calling `onPointClick` (requirement 1.5, 4.1).

Signature (pure projection module, `src/lib/svg/project.ts`):

```ts
export interface Planar {
  x: number; // metres, east
  y: number; // metres, north
}
/** Equirectangular local projection about origin, scaled by cos(midLat). */
export function project(lon: number, lat: number, origin: { lon: number; lat: number; midLat: number }): Planar;
/** Inverse of project. Round-trip partner for property tests. */
export function unproject(p: Planar, origin: { lon: number; lat: number; midLat: number }): [number, number];

export interface Fit {
  scale: number;   // SVG px per metre
  ox: number;      // SVG x of planar origin
  oy: number;
}
/** Uniform-scale fit of a bbox (planar metres) into a viewBox with padding. */
export function fitTransform(bboxM: [number, number, number, number], viewBox: { w: number; h: number; pad: number }): Fit;
/** Pick a "nice" scale-bar length (25/50/100/200/500 m) closest to targetPx at the given scale. */
export function niceScaleBarM(pxPerMetre: number, targetPx: number): { meters: number; px: number };
```

#### SVG projection math

Equirectangular, tangent at the bbox's mid-latitude, in metres:

```
R = 6_371_008.8                                   (IUGG mean Earth radius)
x = R · (lon − lon₀) · π/180 · cos(midLat·π/180)
y = R · (lat₀ − lat) · π/180        (y grows downward in SVG)
```

`fitTransform` computes a single uniform `scale = min((w−2·pad)/bboxW, (h−2·pad)/bboxH)` so shapes are not distorted, and centers the bbox. Route geometry, markers, and the evidence line all pass through the same `project → fitTransform` pipeline, so relative positions match the GL rendering (which uses Web Mercator — shapes agree to well under a marker radius at a 3 km extent; the requirement is that shapes, endpoints, and feature positions correspond, and both are drawn from the same WGS84 input). `unproject∘project` is identity to floating-point precision, giving the round-trip property in requirement 6.4. The scale bar uses `niceScaleBarM` so its pixel length is between ~60 and ~140 px at any zoom extent.

### 4. Nearest segment point — `src/lib/engine/geo.ts` (addition)

```ts
import { nearestPointOnLine } from "@turf/turf";

export interface NearestPoint {
  point: [number, number]; // on the segment
  distanceM: number;       // geodesic, same family as pointToSegmentsMeters
  segmentIndex: number;
}

/** Point on the route geometry closest to `point`, plus the distance. */
export function nearestPointOnSegments(point: [number, number], segments: TrackSegment[]): NearestPoint;
```

Loops segments (same prefilter pattern as `pointToSegmentsMeters`), uses turf `nearestPointOnLine`, keeps the minimum. The evidence distance label uses `Math.round(distanceM)` and the detail panel shows the feature's stored `distanceM`; both derive from the same geodesic helper, so they agree within rounding (requirement 4.2, 4.4). Property: for arbitrary feature/segment positions, `|nearestPointOnSegments(...).distanceM − pointToSegmentsMeters(...)| ≤ 0.01 m` (requirement 6.5).

### 5. Comparison headline — `src/lib/engine/headline.ts` (new, pure)

```ts
import type { SameEndsResult } from "./compare";
import type { MatchedFeature, RouteLike } from "./types";

export interface HeadlineInput {
  sameEnds: SameEndsResult | null;        // null when fewer than 2 routes
  a: RouteSide;                            // route A
  b: RouteSide;                            // route B
}

export interface RouteSide {
  name: string;
  lengthKm: number;                        // from summarizeRoute
  matchCount: number;                      // matched features
  tierCounts: Record<Tier, number>;
  nearestTier1: (Pick<MatchedFeature,
    "distanceM" | "ftr_type" | "topo_name" | "topo_date" | "topo_scale" | "objectid"> & { lon: number; lat: number }) | null;
}

export interface Headline {
  /** The decision sentence. */
  headline: string;
  /** Supporting sentence with lengths/counts, rendered below in muted text. */
  support: string;
  /** True when the route with the nearest shaft is the shorter one. */
  shorterIsNearest: boolean | null;
}

export function comparisonHeadline(input: HeadlineInput): Headline;
```

Wiring rules (all values substituted, nothing hard-coded — requirement 3.1–3.3):

- `sameEnds?.same === true` → first clause "Same start and finish." Else → "Different start or finish (start {startGapM} m, finish {finishGapM} m apart)." from `sameStartFinish` (requirement 3.2).
- Exactly one route has a tier-1 match → "The shorter ride passes {N} m from a {ftr_type-lowercased} recorded on the USGS {topo_name} {topo_date} map." (demo: "The shorter ride passes 4 m from a mine shaft recorded on the USGS Central City 1972 map.") The noun comes from the feature's own `ftr_type`, lowercased, not a literal. If the *longer* ride holds the nearest shaft, the clause names it: "The longer ride …" — driven by comparing `lengthKm`, never assumed.
- Both routes have tier-1 matches → "Both rides pass recorded {noun-plural} … The nearest is {N} m on the {name} ride."
- No tier-1 on either side (but some tier 2–4, or zero everywhere) → decision built from counts, e.g. "Neither ride passes a recorded shaft within 50 m. {count} other recorded feature(s) …" — again all values from `RouteSide`.
- `support`: "Route A: 1.85 km, 1 recorded shaft. Route B: 2.96 km, 0 recorded features." — plural via `tierNoun`.

The unit test (requirement 6.3) asserts: changing any input field (length, count, distance, topo name) changes the output string, and the module source contains no literal "4 m", "1.85", "202224", or "Central City 1972".

### 6. Landing change — `src/app/landing-view.tsx` (edit)

`tryDemo` becomes `router.push("/compare")` after `setRoutes(await loadDemoRoutes())`. Primary button label: "Compare the Central City routes", size `lg`, visually dominant (only filled primary button in the hero). The demo-failure path keeps the existing `setError` state and stays on `/` (requirement 2.3).

### 7. Compare redesign — `src/app/compare/compare-view.tsx` (rewrite) + `src/components/route-card.tsx` (new)

Layout, top to bottom (requirement 3.4–3.10):

1. `MapSurface` (full-width, `h-[420px]`), both routes in ROUTE_HEX colours, shared start/finish markers, amber Shaft_Markers for tier-1 matches of both routes, `evidence` driven by the selected feature.
2. `Headline` block: `comparisonHeadline(...).headline` as `font-display` large text, `support` beneath in muted text.
3. Two route cards in a `md:grid-cols-2` grid. Each card:
   - route name + colour dot (existing),
   - **stat line** as the largest text on the card: `"{lengthKm} km · {count} recorded {noun}"` where noun is `tierNoun(1, count)` for tier-1 counts, or "features" when the count is total-but-not-tier-1 — demo: "1.85 km · 1 recorded shaft" / "2.96 km · 0 recorded features" (requirement 3.5),
   - **proximity line** (only on the card holding the nearest tier-1 match): `"{distanceM} m from the route · {topo_name} {topo_date} (1:{topo_scale}) · condition today unknown"` — demo: "4 m from the route · Central City 1972 (1:24,000) · condition today unknown" (requirement 3.6),
   - **compact tier breakdown** replacing the T1–T4 grid: `"{n} {tierNoun}, {n} {tierNoun}"` for non-zero tiers only, or the zero-result sentence when the route has no matches (requirement 3.7),
   - the ranked `FeatureList` (existing component, now with selection wired to `onSelect` → sets `selected`, passed to MapSurface as `evidence` via `nearestPointOnSegments`).
4. Actions row under the headline / per-card (requirement 3.8): `View USGS record {objectid}` (existing `MINE_RECORD_HTML`), `Open {topo_date} map` (URL from `useTopoSheet`, extracted from `feature-detail.tsx` into `src/lib/client/topo-sheet.ts` so both pages share it), `Create shareable report` → `router.push("/report#z=" + encodeRoutes(pair))`.
5. Loading/error/retry states unchanged from the current compare-view (requirement 3.10); the headline renders only in `state.status === "ok"`.

Dark identity (charcoal, ROUTE_HEX, amber) is preserved — only layout and typography change (requirement 3.9).

### 8. Report additions — `src/app/report/report-view.tsx` (edit)

- Replace the direct `GlMap` with `MapSurface` (requirement 5.6 falls out).
- Insert the `Headline` block above the map, computed with the same `comparisonHeadline` from the decoded routes' matches (requirement 5.2).
- "Copy link" button: `navigator.clipboard.writeText(window.location.href)` with a confirmed state ("Link copied") (requirement 5.4).
- Data_Check_Date line: "USGS mine data queried {fetchedAt}" rendered in the Data sources card where `queried {fetchedAt}` already appears, promoted to its own labelled row (requirement 5.2).
- "Built by Neeraj Kumar" footer on every report (requirement 5.3).
- Print styles: extend the existing `no-print` / `print-card` classes so Copy link and the action bar are excluded, and the map/SVG, headline, per-route feature lists, method, and attribution each print as page-sized cards (requirement 5.5).
- Broken-hash state unchanged (requirement 5.7).

### 9. Zero-result wording — `src/components/ui-states.tsx` + `src/lib/engine/summary.ts` (edit)

`NO_FEATURES_TEXT` becomes: "0 records within 50 m in the USGS dataset. This does not mean there are no mines." Rendered by `ZeroResult` on Compare and Report (requirement 4.6). `check:wording` passes: none of the banned phrases appear.

## Data Models

No USGS schema or `MatchedFeature` changes (confirmed by requirements notes). New/changed types:

```ts
// src/lib/engine/geo.ts (addition)
export interface NearestPoint { point: [number, number]; distanceM: number; segmentIndex: number; }

// src/lib/engine/headline.ts (new) — see §5 above
export interface RouteSide { name: string; lengthKm: number; matchCount: number; tierCounts: Record<Tier, number>; nearestTier1: … | null; }
export interface Headline { headline: string; support: string; shorterIsNearest: boolean | null; }

// src/components/map/map-surface.tsx (new)
export interface Evidence { point: [number, number]; nearest: [number, number]; distanceM: number; color: string; objectid: number; }
export type MapMode = "probing" | "gl" | "svg";

// src/lib/svg/project.ts (new) — see §3 above
export interface Planar { x: number; y: number; }
export interface Fit { scale: number; ox: number; oy: number; }

// src/components/map/gl-map.tsx (addition to GlMapProps)
onInitError?: () => void;
evidence?: Evidence | null;
```

`Evidence` is derived client-side per selection:

```ts
const evidence: Evidence | null = useMemo(() => {
  if (!selected || state.status !== "ok") return null;
  const np = nearestPointOnSegments([selected.lon, selected.lat], route.segments);
  return { point: [selected.lon, selected.lat], nearest: np.point, distanceM: np.distanceM, color: ROUTE_HEX[i], objectid: selected.objectid };
}, [selected, state, route]);
```

Selection state (`selected: MatchedFeature | null`) lives in `compare-view` / `check-view`; setting a new feature or clearing it replaces the single `evidence` object, so only one line is ever drawn (requirement 4.7).

## Error Handling

| Failure | Handling | Requirement |
|---|---|---|
| WebGL2 context unavailable or MapLibre init error | `hasWebGL2()` probe + `onInitError` callback → switch `mode: "svg"`, remove the half-created map, render SvgMap in the same slot; no unhandled promise/error surfaces | 1.1 |
| Demo GPX fetch fails on landing | existing `setError` message, stay on `/`, button re-enabled | 2.3 |
| USGS query fails / loading | existing `ErrorBlock` with retry / `LoadingBlock`; headline and cards render only on `ok` — never a zero-count headline during loading | 3.10 |
| `nearestPointOnSegments` on empty segments | returns `distanceM: Infinity`-guarded `null` from the caller; evidence overlay simply not rendered | 4.7 |
| Hash undecodable on `/report` | existing `linkBroken` state: "This share link could not be read." | 5.7 |
| Clipboard API unavailable | Copy button degrades to selecting the URL text and showing the permalink in a readonly input | 5.4 |
| Topo sheet lookup fails | existing `useTopoSheet` states (none/error) already render fallback text; "Open {year} map" action falls back to the record link | 3.8 |
| Print without WebGL | SvgMap prints identically (pure SVG); print CSS already scoped via `no-print` | 5.5–5.6 |

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

PBT **is** applicable to this feature: the headline builder, stat/proximity/breakdown formatters, the SVG projection, and the nearest-point computation are all pure functions with large input spaces. The rendering, journey, and WebGL-capability behaviors are integration-tested (see Testing Strategy). fast-check (already a dev dependency) is the property library; every property test runs minimum 100 iterations and is tagged `Feature: judge-journey, Property {number}: {text}`.

### Property 1: Headline reflects engine outputs

*For any* valid `HeadlineInput` (both route sides, any `sameEnds` result, any combination of tier counts and nearest tier-1 matches), `comparisonHeadline` SHALL produce strings that contain the substituted values (lengths, counts, nearest tier-1 distance, topo name/year, end gaps) and follow the correct branch (same vs different ends; one/both/neither route with tier-1 matches). Additionally, for any input, mutating exactly one field (lengthKm, matchCount, nearest distance, topo_name) SHALL change the headline or support text, and no other field may be affected.

**Validates: Requirements 3.1, 3.2, 3.3, 6.3**

### Property 2: SVG projection round trip

*For any* route geometry (arbitrary coordinate lists within the Colorado bounding box) and any projection origin, projecting every point with `project` and recovering it with `unproject` SHALL reproduce the original [lon, lat] within 1e-6 degrees; and `fitTransform` SHALL use a single uniform scale so that projected distances within the fit preserve their ratios (no axis distortion).

**Validates: Requirements 1.4, 6.4**

### Property 3: Drawn evidence distance equals engine distance

*For any* feature point and any route segment set, `nearestPointOnSegments(point, segments).distanceM` SHALL equal `pointToSegmentsMeters(point, segments)` within 0.01 m, and the returned `point` SHALL lie on one of the given segments (its distance to that segment is zero within 0.01 m).

**Validates: Requirements 4.2, 4.4, 6.5**

### Property 4: Stat line is complete and correctly pluralized

*For any* `RouteSummary` (any lengthKm, any tier counts), the stat line SHALL contain the length in km, the total matched-feature count, and the correct `tierNoun` plural for tier-1 counts (or "features" when no tier-1 matches exist), and SHALL NOT contain a count for tiers with zero matches.

**Validates: Requirements 3.5, 3.7**

### Property 5: Proximity line carries full source metadata

*For any* nearest tier-1 `MatchedFeature`, the proximity line SHALL contain the rounded `distanceM`, `topo_name`, `topo_date`, the `topo_scale` in `1:N` form, and the phrase "condition today unknown", in that order.

**Validates: Requirements 3.6**

### Property 6: Zero-result wording is uniform

*For any* route with zero matched features, both the Compare card and the Report section SHALL render exactly "0 records within 50 m in the USGS dataset. This does not mean there are no mines."

**Validates: Requirements 4.6**

### Non-property testing (per prework)

Requirements 1.1–1.2, 1.5–1.7, 2.1–2.3, 3.4, 3.8–3.10, 4.1, 4.3, 4.5, 4.7, 5.1–5.7, 6.1–6.2, 6.6–6.8 are covered by integration (Playwright journeys), example unit tests, and smoke commands as detailed in the Testing Strategy. Visual claims (2.2, 3.9) are verified by screenshots only and make no automated assertion beyond class presence.

## Testing Strategy

### Unit + property tests (vitest, `src/lib/**` colocated or `tests/engine`)

| Test | Type | What it verifies |
|---|---|---|
| `tests/engine/headline.test.ts` | Property (P1) + literal scan | headline input-sensitivity and branch behaviour; source contains no hard-coded "4 m", "1.85", "202224", "Central City 1972" |
| `tests/engine/svg-project.test.ts` | Property (P2) | project/unproject round trip, uniform fit scale, niceScaleBarM output between 60–140 px equivalent |
| `tests/engine/nearest-point.test.ts` | Property (P3) | nearest-point distance equals engine distance within 0.01 m; returned point lies on a segment |
| `tests/engine/card-lines.test.ts` | Property (P4, P5) | stat line and proximity line content/pluralization over generated summaries and matches |
| `tests/engine/zero-result.test.ts` | Example (P6) | amended constant used by ZeroResult paths |

All property tests: `fast-check` with `numRuns: 100` minimum, each tagged with the design property comment, e.g. `// Feature: judge-journey, Property 1: Headline reflects engine outputs`.

### Playwright journeys (`tests/e2e`)

1. `judge-journey-gl.spec.ts` — WebGL enabled: landing button → `/compare` → headline visible with substituted values → click tier-1 feature → evidence line + "4 m" label visible → "Create shareable report" → report headline, features, method, data-check date, "Built by Neeraj Kumar" visible → copy link confirms (clipboard permission granted).
2. `judge-journey-nogl.spec.ts` — same journey with an init script that returns `null` from `HTMLCanvasElement.prototype.getContext` for webgl/webgl2: asserts the SVG map renders, no mapping `<canvas>` exists, evidence line and label visible in SVG, report reopens in a fresh context from the captured permalink and renders with the SVG map.
3. Existing `screens.spec.ts` and suites re-run; new screenshots captured via a `screens:nogl` variant or a dedicated spec writing to `docs/screenshots/`.

### Quality gates (requirement 6.6)

- `npm run test` (vitest run, includes all pre-existing suites), `npm run build`, `npm run lint`, `npm run check:wording` — all must pass.
- `docs/screenshots/` refreshed (landing, compare GL, compare SVG, evidence inspection, report) and `TEST_REPORT.md` updated with the new and re-run suites; documentation describes automated verification only, no user-testing claims (requirement 6.7–6.8), checked by a grep over the docs for "user test(ed|ing)"-style claims recorded in TEST_REPORT.md.
