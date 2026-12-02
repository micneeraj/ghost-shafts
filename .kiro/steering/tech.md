# Tech

## Stack
- Next.js (App Router, Turbopack), React 19, TypeScript in strict mode.
- Tailwind CSS v4, shadcn/ui components (base style), Framer Motion for transitions.
- MapLibre GL for maps. The worker is served from `public/maplibre-gl-worker.mjs` (set in `src/components/map/gl-map.tsx`).
- Turf (`@turf/turf`) for geodesic distance and length; `fast-xml-parser` for GPX; `lz-string` for permalinks.
- Tests: Vitest for unit, property and acceptance tests; fast-check for property-based tests; Playwright for the browser click-through.
- Model Context Protocol server: `@modelcontextprotocol/sdk` over stdio, in `mcp/usgs-mcp/`.

## Folder layout
- `src/lib/engine/`: **pure TypeScript** domain logic (GPX, distance, matching, severity, summaries, comparison, alternatives). No React, no `fetch`, no DOM. It must stay fully unit tested.
- `src/lib/usgs/`: ArcGIS record mapping (`mapping.ts`) and client-safe URLs (`urls.ts`). The server client lives in `client.ts` and uses Node modules.
- `src/app/api/`: server proxies for USGS (`mines`, `trails`, `topo-lookup`). All USGS calls from the browser go through these.
- `src/app/<screen>/`: screens. `src/components/`: shared UI. `src/lib/client/`: browser-only helpers.
- `tests/engine`, `tests/acceptance`, `tests/alternatives`, `tests/e2e`: test suites.
- `fixtures/`: recorded USGS responses with `.meta.json` sidecars. See `data-rules.md`.
- `scripts/`: fixture refresh, demo route builder, route comparison, wording check, MCP verifier.

## Commands
- `npm run dev`, `npm run build`, `npm run start`
- `npm run test` (Vitest), `npx playwright test` (browser), `npm run lint`, `npx tsc --noEmit`
- `npm run check:wording`, `npm run fixtures`, `npx tsx scripts/mcp-verify.mts`

## Code rules
- Engine functions take data as arguments and never call the network.
- Lint must pass with zero warnings. Use targeted `eslint-disable` comments only with a reason.
- Do not add a `runtime` export to route handlers (Next 16 cache components).
- Keep source files UTF-8. Do not edit files with a tool that changes encoding.
