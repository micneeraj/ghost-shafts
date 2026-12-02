# Requirements: Safer Alternative

Scope: a panel on Route Check that proposes up to two alternative routes over official USGS National Map trails. Each alternative has the same start and finish as the original and fewer recorded shafts or adits within 50 m.

Glossary: **Original** is the loaded route. **Alternative** is a candidate built from trail paths. **Tier 1** is a shaft (Mine Shaft, air or vertical shaft). **Tier 2** is an adit. **Risk count** is tier 1 plus tier 2 features within 50 m.

## Finding alternatives
- REQ-1: WHEN the user selects "Find alternatives" for a loaded route, THE SYSTEM SHALL load official trail paths (National Map layer 37) within the route's bounding box padded by 300 m.
- REQ-2: THE SYSTEM SHALL build a trail graph whose nodes are trail endpoints, snapped together when within 1 m, and whose edges are whole trail paths.
- REQ-3: WHEN building the graph, THE SYSTEM SHALL count the risk features (tier 1 and 2) within 50 m of each edge, using the USGS mine records already loaded for the route.
- REQ-4: IF no graph node lies within 30 m of the original's start or finish, THEN THE SYSTEM SHALL report that no alternative can be built from the trail network, and SHALL NOT show alternatives.
- REQ-5: THE SYSTEM SHALL report an alternative only if its start and its finish each lie within 30 m of the original's start and finish.
- REQ-6: THE SYSTEM SHALL report an alternative only if its tier 1 count is no greater than the original's tier 1 count, and its tier 1 plus tier 2 count is strictly less than the original's.
- REQ-7: THE SYSTEM SHALL report at most two alternatives, ordered by risk count and then by length.
- REQ-8: WHEN no alternative meets REQ-5 and REQ-6, THE SYSTEM SHALL say: "No alternative on official trails has fewer shafts or adits within 50 m than this route, with the same start and finish."

## Presenting results
- REQ-9: FOR each alternative, THE SYSTEM SHALL show its name, its length, and its length difference from the original, signed.
- REQ-10: FOR each alternative, THE SYSTEM SHALL show its start and finish gaps in metres from the original's ends.
- REQ-11: FOR each alternative, THE SYSTEM SHALL show the recorded counts in plain language built from real numbers, including the explicit zero sentence when there are no features.
- REQ-12: FOR each tier 1 or 2 feature on an alternative, THE SYSTEM SHALL show the honest trace sentence: "The USGS {topo_name} {topo_date} map records a {ftr_type} {N} m from this route. Its condition today is unknown."
- REQ-13: WHILE alternatives are shown for the active route, THE SYSTEM SHALL draw them on the map in a colour different from the routes.
- REQ-14: IF the trail request fails, THEN THE SYSTEM SHALL show "USGS service didn't respond, retry." with a retry, and SHALL NOT show zero alternatives.

## Honest wording and limits
- REQ-15: THE SYSTEM SHALL NOT describe an alternative as open, safe, dangerous, or verified. Alternatives are routes on official trails with recorded counts only.
- REQ-16: THE SYSTEM SHALL state that official trail data excludes informal paths.

## Map fit (related fix)
- REQ-17: WHEN the routes are loaded, and WHEN the set, identity, or geometry of the routes changes, THE SYSTEM SHALL fit the map to the bounds of all loaded routes, including when a new route set has the same route ids.

## Acceptance (real data)
- REQ-18: GIVEN demo-data/route_A_fast_money.gpx and the recorded fixtures, THE SYSTEM SHALL include an alternative with length about 2.96 km, zero features, and the same start and finish (Easy Money path).
