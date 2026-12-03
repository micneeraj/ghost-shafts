"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { useRoutes } from "@/components/providers/routes-provider";
import { MapSurface, type Basemap } from "@/components/map/map-surface";
import { FeatureDetail } from "@/components/feature-detail";
import { FeatureList } from "@/components/feature-list";
import { RouteSummaryCard } from "@/components/route-summary-card";
import { EmptyRoutes, ErrorBlock, LoadingBlock, ZeroResult } from "@/components/ui-states";
import { ShareButton } from "@/components/share-button";
import { TierLegend, distanceLabel } from "@/components/tier";
import { Button } from "@/components/ui/button";
import { useMatches, routesBBox } from "@/lib/client/use-matches";
import { loadDemoRoutes } from "@/lib/client/demo";
import { readGpxFiles } from "@/lib/client/upload";
import { ROUTE_HEX, TIER_HEX, TIER_RADIUS } from "@/lib/client/colors";
import {
  summarizeRoute,
  sameStartFinish,
  sortMatches,
  findAlternatives,
  paddedBBox,
  routeLengthMeters,
  type Alternative,
  type MineFeature,
} from "@/lib/engine";
import type { Route } from "@/lib/engine/types";
import { AlternativesPanel, type AltState } from "@/components/alternatives-panel";
import { fetchTrails, type Bbox } from "@/lib/client/use-matches";
import { nearestPointOnSegments } from "@/lib/engine/geo";
import type { Evidence } from "@/components/map/evidence";
import type { MatchedFeature } from "@/lib/engine/types";

export function CheckView() {
  const { routes, ready, setRoutes, addRoutes } = useRoutes();
  const [demoError, setDemoError] = useState<string | null>(null);
  const [uploadErrors, setUploadErrors] = useState<string[]>([]);
  const [basemap, setBasemap] = useState<Basemap>("map");
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [flyTo, setFlyTo] = useState<{ lon: number; lat: number; zoom?: number } | null>(null);
  const [flyKey, setFlyKey] = useState(0);
  const [tab, setTab] = useState<string | null>(null);
  const activeTab = tab && routes.some((r) => r.id === tab) ? tab : routes[0]?.id;
  const fileInput = useRef<HTMLInputElement>(null);
  const autoDemo = useRef(false);

  // ?demo=1 loads the Central City routes automatically (used by the demo button and tests).
  useEffect(() => {
    if (!ready || autoDemo.current) return;
    const wantsDemo = new URLSearchParams(window.location.search).get("demo") === "1";
    if (wantsDemo && routes.length === 0) {
      autoDemo.current = true;
      loadDemoRoutes()
        .then(setRoutes)
        .catch((e: Error) => setDemoError(e.message));
    }
  }, [ready, routes.length, setRoutes]);

  const visibleRoutes = useMemo(() => routes.filter((r) => !hidden.has(r.id)), [routes, hidden]);
  const { state, retry } = useMatches(routes);
  const [alt, setAlt] = useState<AltState | null>(null);

  async function findAlt(r: Route, mines: MineFeature[]) {
    setAlt({ routeId: r.id, status: "loading" });
    try {
      const trails = await fetchTrails([paddedBBox(r.segments, 300) as Bbox]);
      setAlt({ routeId: r.id, status: "done", result: findAlternatives(r, mines, trails) });
    } catch (e) {
      setAlt({
        routeId: r.id,
        status: "error",
        message: e instanceof Error ? e.message : "USGS service didn't respond, retry.",
      });
    }
  }

  const colorOf = (id: string) =>
    ROUTE_HEX[
      Math.max(
        0,
        routes.findIndex((r) => r.id === id),
      ) % ROUTE_HEX.length
    ];

  const summaries = useMemo(() => {
    if (state.status !== "ok") return {};
    const out: Record<string, ReturnType<typeof summarizeRoute>> = {};
    for (const r of routes) out[r.id] = summarizeRoute(r, state.byRoute[r.id] ?? []);
    return out;
  }, [state, routes]);

  const sameEnds = useMemo(() => {
    if (routes.length < 2) return null;
    return sameStartFinish(routes[0], routes[1]);
  }, [routes]);

  const allMatches: MatchedFeature[] = useMemo(() => {
    if (state.status !== "ok") return [];
    const seen = new Map<number, MatchedFeature>();
    for (const r of visibleRoutes)
      for (const m of state.byRoute[r.id] ?? []) if (!seen.has(m.objectid)) seen.set(m.objectid, m);
    return sortMatches([...seen.values()]);
  }, [state, visibleRoutes]);

  const byRoute = state.status === "ok" ? state.byRoute : null;
  const selected = useMemo(() => {
    if (selectedId == null || !byRoute) return null;
    const feature = routes
      .flatMap((r) => (byRoute[r.id] ?? []).map((m) => ({ feature: m, route: r })))
      .find((x) => x.feature.objectid === selectedId);
    return feature ?? null;
  }, [selectedId, byRoute, routes]);

  // Inspectable evidence: recorded point to the nearest segment of its route.
  const evidence = useMemo<Evidence | null>(() => {
    if (!selected) return null;
    const np = nearestPointOnSegments([selected.feature.lon, selected.feature.lat], selected.route.segments);
    if (!np) return null;
    return {
      point: [selected.feature.lon, selected.feature.lat],
      target: np.point,
      label: `${Math.round(np.distanceM)} m`,
    };
  }, [selected]);

  const points = useMemo(
    () =>
      allMatches.map((m) => ({
        id: m.objectid,
        lon: m.lon,
        lat: m.lat,
        color: TIER_HEX[m.tier],
        radius: TIER_RADIUS[m.tier],
        label: distanceLabel(m.distanceM),
        selected: m.objectid === selectedId,
      })),
    [allMatches, selectedId],
  );

  const lines = useMemo(
    () =>
      visibleRoutes.map((r) => ({
        id: r.id,
        color: colorOf(r.id),
        width: 4,
        parts: r.segments.map((s) => s.coords),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [visibleRoutes, routes],
  );

  const activeRoute = routes.find((r) => r.id === activeTab);
  const okMines = state.status === "ok" ? state.mines : null;
  // Alternatives for the active route are drawn in paper white.
  const altLines = useMemo(() => {
    if (!alt || alt.status !== "done" || alt.result.status !== "ok" || alt.routeId !== activeTab) return [];
    return alt.result.alternatives.map((a: Alternative) => ({
      id: a.route.id,
      color: "#ece9e1",
      width: 3,
      parts: a.route.segments.map((s) => s.coords),
    }));
  }, [alt, activeTab]);
  const allLines = useMemo(() => [...lines, ...altLines], [lines, altLines]);

  const fitBounds = routesBBox(visibleRoutes.length ? visibleRoutes : routes);
  // Refit whenever the set, identity or geometry of the routes changes (not just the count).
  const fitKey =
    visibleRoutes.map((r) => r.id).join(",") +
    "|" +
    routes
      .map((r) => `${r.id}:${r.segments.length}:${r.segments[0]?.coords.length}:${r.segments[0]?.coords[0]?.join(",")}`)
      .join("|");

  function select(f: MatchedFeature) {
    setSelectedId(f.objectid);
    setFlyTo({ lon: f.lon, lat: f.lat, zoom: 16 });
    setFlyKey((k) => k + 1);
  }

  async function onFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const { routes: parsed, errors } = await readGpxFiles(Array.from(files), "u");
    setUploadErrors(errors);
    if (parsed.length) addRoutes(parsed.map((r, i) => ({ ...r, id: `${r.id}-${Date.now()}-${i}` })));
    if (fileInput.current) fileInput.current.value = "";
  }

  function toggle(id: string) {
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  if (!ready)
    return (
      <div className="mx-auto max-w-6xl px-5 py-10">
        <LoadingBlock label="Loading your routes…" />
      </div>
    );

  if (routes.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-16">
        {demoError ? <ErrorBlock message={demoError} /> : <EmptyRoutes />}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Route Check</p>
            <h1 className="font-display text-3xl sm:text-4xl">What the old maps recorded near your trail</h1>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
              Features are USGS map records within 50 m of each route. Distance is measured to the recorded map point.
              Their condition today is unknown.
            </p>
          </div>
          <div className="no-print flex flex-col items-start gap-3 md:items-end">
            <ShareButton routes={routes} />
          </div>
        </div>

        <div className="no-print mt-6 flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Basemap"
            className="inline-flex rounded-lg border border-border bg-card p-1 text-sm"
          >
            {(["map", "satellite"] as Basemap[]).map((b) => (
              <button
                key={b}
                type="button"
                aria-pressed={basemap === b}
                onClick={() => setBasemap(b)}
                className={`rounded-md px-3 py-1.5 capitalize transition-colors ${basemap === b ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground"}`}
              >
                {b === "map" ? "Map" : "Satellite"}
              </button>
            ))}
          </div>
          {basemap === "satellite" && (
            <p className="text-xs text-muted-foreground">Satellite view (context only, not verification)</p>
          )}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {routes.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => toggle(r.id)}
                aria-pressed={!hidden.has(r.id)}
                className={`flex items-center gap-2 rounded-full border px-3 py-1 text-xs transition-opacity ${hidden.has(r.id) ? "border-border opacity-40" : "border-border"}`}
              >
                <span className="h-2 w-4 rounded-full" style={{ background: colorOf(r.id) }} aria-hidden="true" />
                {r.name}
              </button>
            ))}
            <input
              ref={fileInput}
              type="file"
              accept=".gpx,application/gpx+xml"
              multiple
              className="sr-only"
              id="add-gpx"
              onChange={(e) => onFiles(e.target.files)}
            />
            <Button variant="outline" size="sm" onClick={() => fileInput.current?.click()}>
              Add GPX
            </Button>
          </div>
        </div>
        {uploadErrors.length > 0 && (
          <div role="alert" className="mt-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
            {uploadErrors.map((e) => (
              <p key={e}>{e}</p>
            ))}
          </div>
        )}
        {demoError && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {demoError}
          </p>
        )}

        <div className="mt-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <section aria-label="Map" className="min-w-0">
            <MapSurface
              ariaLabel="Route map with recorded mine features"
              className="h-[62vh] min-h-[420px] lg:h-[calc(100vh-18rem)]"
              basemap={basemap}
              lines={allLines}
              points={state.status === "ok" ? points : []}
              onPointClick={(id) => {
                const f = allMatches.find((m) => m.objectid === id);
                if (f) select(f);
              }}
              fitKey={fitKey}
              fitBounds={fitBounds}
              flyTo={flyTo}
              flyKey={flyKey}
              evidence={evidence}
            />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <TierLegend />
              <p className="text-xs text-muted-foreground">
                Basemap: Carto dark (OpenStreetMap contributors). Satellite: Esri World Imagery.
              </p>
            </div>
          </section>

          <aside className="min-w-0 space-y-5" aria-label="Route results">
            {state.status === "loading" && <LoadingBlock />}
            {state.status === "error" && <ErrorBlock message={state.message} onRetry={retry} />}
            {state.status === "ok" && (
              <>
                {sameEnds && routes.length >= 2 && (
                  <p className="text-xs text-muted-foreground">
                    {sameEnds.same
                      ? "Same start and finish (both ends within 30 m)."
                      : `Different start or finish: start ${sameEnds.startGapM} m, finish ${sameEnds.finishGapM} m apart.`}
                  </p>
                )}
                {routes.map((r) => (
                  <RouteSummaryCard key={r.id} summary={summaries[r.id]} color={colorOf(r.id)} />
                ))}

                {activeRoute && (
                  <AlternativesPanel
                    route={activeRoute}
                    originalKm={routeLengthMeters(activeRoute.segments) / 1000}
                    alt={alt}
                    canSearch={okMines !== null}
                    onFind={() => okMines && findAlt(activeRoute, okMines)}
                  />
                )}
                <div>
                  <div
                    role="tablist"
                    aria-label="Choose a route to list its features"
                    className="flex gap-1 rounded-lg border border-border bg-card p-1 text-sm"
                  >
                    {routes.map((r) => (
                      <button
                        key={r.id}
                        id={`tab-${r.id}`}
                        role="tab"
                        type="button"
                        aria-selected={activeTab === r.id}
                        aria-controls={`panel-${r.id}`}
                        onClick={() => setTab(r.id)}
                        className={`flex-1 truncate rounded-md px-3 py-1.5 transition-colors ${activeTab === r.id ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                      >
                        {r.name.split("·")[0].trim()}
                      </button>
                    ))}
                  </div>
                  {routes
                    .filter((r) => r.id === activeTab)
                    .map((r) => (
                      <div
                        key={r.id}
                        role="tabpanel"
                        id={`panel-${r.id}`}
                        aria-labelledby={`tab-${r.id}`}
                        className="mt-3"
                      >
                        {(state.byRoute[r.id] ?? []).length === 0 ? (
                          <ZeroResult routeName={r.name} />
                        ) : (
                          <FeatureList features={state.byRoute[r.id]} selectedId={selectedId} onSelect={select} />
                        )}
                      </div>
                    ))}
                </div>

                {selected && <FeatureDetail feature={selected.feature} satelliteOn={basemap === "satellite"} />}
              </>
            )}
            {state.status === "idle" && <LoadingBlock />}
          </aside>
        </div>
      </motion.div>
    </div>
  );
}



