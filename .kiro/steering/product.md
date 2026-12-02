# Product: Ghost Shafts

Tagline: **Old maps remember what trails forget.**

## What it does
Ghost Shafts checks a GPX route against the USGS Mine Symbols dataset: mine, prospect, and adit points digitized from historical topographic maps (1886–2006). It lists each recorded point within 50 m of the route, ranked by severity, and links every point to its USGS source record and, when matched, the scanned map sheet.

## Users
US hikers and mountain bikers planning routes who want to know what the old maps recorded near a trail. Secondary: people comparing two routes, and people scanning every official trail in an area.

## Screens
Home, Route Check, Compare, Area Scan, Shareable Report, Method & Limits. Safer Alternative is a panel on Route Check.

## Honest-wording rule (applies to every user-facing string)
Every flagged feature is described with exactly this sentence shape:

> The USGS {topo_name} {topo_date} map records a {ftr_type} {N} m from this route. Its condition today is unknown.

- Distance is the distance to the recorded map point, in whole metres.
- Never say a feature "is open", "is dangerous", "exists today", or "is verified". Use `scripts/check-wording.mjs` to check.
- Satellite imagery is context only. Always label it: *Satellite view (context only, not verification)*.
- Zero results are shown as a result: *No recorded mine features within 50 m of this route in the USGS dataset.* Never a blank screen, never a silent zero.
- If USGS does not respond, say so and offer a retry. Never show zero for a failed request.

## Limits to keep visible
- Positional accuracy: old and small-scale maps can be tens of metres off.
- Condition today is unknown.
- Official trail data excludes informal paths and quarry swimming spots.

## Credits
Footer, README and reports say "Built by Neeraj Kumar". Nothing else.
