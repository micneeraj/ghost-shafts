# Requirements Document

Feature: Trail Crossings

## Introduction

The Safer Alternative feature builds a trail graph whose nodes are trail endpoints snapped within 1 m, so trails only connect at shared endpoints. Where two official trails cross mid-segment, the graph has no node at the crossing and the search cannot switch trails there. This feature splits trail paths at true line intersections, rebuilds the trail graph with crossings as nodes, and re-computes risk per split edge. The change lives entirely in the engine (`src/lib/engine/`), stays pure, and is verified with property tests and real USGS data for Central City.

## Glossary

- **System**: the Ghost Shafts application, engine and screens together.
- **Trail Graph**: nodes and edges built from official trail paths; edges carry a risk count.
- **Trail path**: one recorded segment of an official trail, a sequence of coordinates.
- **Intersection point**: a coordinate where two trail paths' lines truly cross, computed with `@turf/lineIntersect`.
- **Snapped intersection**: an intersection point merged into an existing graph node when within 1 m.
- **Split edge**: the piece of a trail path between two consecutive nodes (endpoints or intersections).
- **Risk count**: the number of tier 1 (shaft) and tier 2 (adit) features within 50 m of a path, from real USGS mine records.
- **Original route**: the GPX route loaded in Route Check, matched against the mine records.
- **Easy Money path**: the real alternative returned today for the Route A / Route B demo pair in Central City.

## Requirements

### Requirement 1: Intersection splitting

**User Story:** As a hiker using Safer Alternative, I want the trail graph to connect trails wherever they truly cross, so that alternatives are not limited to shared endpoints.

#### Acceptance Criteria

1. WHEN the trail graph is built, THE SYSTEM SHALL compute true line intersections between trail paths within the loaded trail set using `@turf/lineIntersect` on each path pair whose bounding boxes overlap.
2. WHEN an intersection point lies within 1 m of an existing node or of another intersection point, THE SYSTEM SHALL snap the points together into a single node.
3. THE SYSTEM SHALL split every trail path at each intersection point on it, so that each piece between consecutive nodes becomes its own edge in the rebuilt graph.
4. IF two paths share coordinates along an overlap rather than a single crossing, THEN THE SYSTEM SHALL treat each computed intersection point as a split point, without inventing intersections.
5. THE SYSTEM SHALL keep the graph a directed search over undirected edges: each split edge remains traversable in both directions between its two nodes.

### Requirement 2: Splitting preserves length

**User Story:** As a developer, I want splitting to preserve total trail length, so that reported alternative lengths stay trustworthy.

#### Acceptance Criteria

1. FOR ALL trail sets, THE SYSTEM SHALL produce split edges whose summed length equals the original paths' total length within 0.5 m (property: total split length minus total original length has absolute value at most 0.5).
2. THE SYSTEM SHALL compute split edge lengths from the split geometry (the original subsequence of coordinates), not from simplified or re-densified geometry.

### Requirement 3: Endpoint and route preservation

**User Story:** As a developer, I want the rebuilt graph to keep every connection the old graph had, so that no existing alternative is lost.

#### Acceptance Criteria

1. FOR ALL trail sets, every original trail endpoint SHALL remain a graph node in the rebuilt graph (property).
2. FOR ALL original routes, paths found on the old endpoint-only graph SHALL remain findable on the rebuilt graph (property: route preservation).
3. WHEN the rebuilt graph is built from the same trails, THE SYSTEM SHALL produce a connected subgraph between any two nodes that were connected before the rebuild.

### Requirement 4: Risk re-computation

**User Story:** As a hiker reading the Safer Alternative panel, I want each split edge's risk count to reflect the real USGS records, so that counts stay honest after splitting.

#### Acceptance Criteria

1. WHEN the graph is rebuilt, THE SYSTEM SHALL recompute the risk count for every split edge by matching tier 1 and tier 2 mine features within 50 m of that edge's geometry, from the same USGS records already loaded.
2. THE SYSTEM SHALL compute the risk count of a full trail path as derivable from its split edges, so that edge-level counts and path-level counts stay consistent.
3. THE SYSTEM SHALL keep all splitting, snapping, and graph code in `src/lib/engine/` as pure TypeScript with no network, DOM, or React dependencies.

### Requirement 5: Alternatives on the rebuilt graph

**User Story:** As a hiker, I want Safer Alternative to find more valid alternatives where trails cross, so that safer options are not missed.

#### Acceptance Criteria

1. WHEN the user selects "Find alternatives" on a route, THE SYSTEM SHALL search the rebuilt graph (with crossings as nodes) instead of the endpoint-only graph.
2. THE SYSTEM SHALL keep all existing alternative guarantees: start and finish within 30 m of the original's ends, tier 1 no greater than the original's, tier 1 plus tier 2 strictly less than the original's, at most two alternatives ordered by risk then length.
3. IF no alternative is found on the rebuilt graph, THEN THE SYSTEM SHALL show the existing no-alternative sentence.

### Requirement 6: Real-data verification (Central City)

**User Story:** As the maintainer, I want the change verified against recorded USGS data, so that known numbers do not silently move.

#### Acceptance Criteria

1. WHEN verified against live USGS data for Central City via the MCP tools, Route A SHALL still record exactly 1 shaft (objectid 202224) within 50 m at approximately 4 m distance.
2. WHEN verified against live USGS data for Central City, Route B SHALL still record 0 features within 50 m, shown as the explicit zero sentence.
3. WHEN verified against live USGS data for Central City, the area scan SHALL still record 13 features within 50 m across the 14 official trails in the scanned area.
4. WHEN Safer Alternative is run for the demo route pair on the rebuilt graph, THE SYSTEM SHALL still return the Easy Money path, and the verification SHALL report whether any new alternative appears.
5. IF any verified number changes from the values above, THEN the change SHALL be investigated and documented before the feature is accepted, per the data rules.

### Requirement 7: Build and test health

**User Story:** As the maintainer, I want the suite green after the change, so that the feature ships without regressions.

#### Acceptance Criteria

1. WHEN the property tests (fast-check) for length preservation, endpoint preservation, and route preservation run, THE SYSTEM SHALL pass them using only real recorded data (fixtures, demo GPX, or live responses) as inputs, never synthetic mine or trail data.
2. WHEN `npm run test`, `npm run build`, and `npm run lint` run, THE SYSTEM SHALL pass all three with zero lint warnings.
3. WHILE the honest-wording rule applies, THE SYSTEM SHALL NOT introduce any user-facing string that describes a feature as open, dangerous, or verified; `npm run check:wording` SHALL pass.

### Requirement 8: Out of scope

**User Story:** As the maintainer, I want scope fixed, so that unrelated edits are not bundled.

#### Acceptance Criteria

1. THE SYSTEM SHALL limit code changes to the trail-crossings change (splitting, snapping, graph rebuild, risk re-computation, tests, verification). The README "Built with Kiro" section is out of scope for this feature.
