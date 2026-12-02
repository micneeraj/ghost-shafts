# Kiro MCP check: USGS MCP server

Run: 2026-12-02T17:37:18.880Z
Server: `mcp/usgs-mcp/src/index.mts`, started over stdio by `scripts/mcp-verify.ts` with the MCP SDK client (the same protocol a Kiro MCP config uses, see `.kiro/settings/mcp.json`).
Tools exposed: `query_mines`, `query_trails`, `get_source_record`, `match_route`, `scan_area`.

Result: **all checks pass** (12/12)

| Check | Expected | Actual | Result |
| --- | --- | --- | --- |
| Route A feature count | 1 | 1 | pass |
| Route A objectid 202224 present | Mine Shaft, Central City 1972 | Mine Shaft, Central City 1972 | pass |
| Route A distance to 202224 | 4 m (±1) | 3.51 m | pass |
| Route A length | ≈1.85 km | 1.845 km | pass |
| Route B feature count | 0 | 0 | pass |
| Route B length | ≈2.96 km | 2.956 km | pass |
| Area: distinct trail names | 14 | 14 | pass |
| Area: names with a feature within 50 m | 13 | 13 | pass |
| Area: Easy Money Trail | 0 | 0 | pass |
| Source record 202224 | found, Mine Shaft | Mine Shaft | pass |
| Mines in bbox (live) | 1618 (fixture) | 1618 | pass |
| Trail names in bbox (layer 37, live) | 14 | 14 | pass |

Notes:
- Mine and trail numbers come from the live USGS services through the MCP server, not from the fixtures. The fixture counts are 1,618 mines and 14 trail names.
- Acceptance values are the ones in the project spec. They were not edited to match results.
