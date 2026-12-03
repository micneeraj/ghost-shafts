"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useRoutes } from "@/components/providers/routes-provider";
import { RouteCard } from "@/components/route-card";
import { EmptyRoutes, ErrorBlock, LoadingBlock } from "@/components/ui-states";
import { Button } from "@/components/ui/button";
import { MapSurface } from "@/components/map/map-surface";
import { useMatches, routesBBox } from "@/lib/client/use-matches";
import { encodeRoutes } from "@/lib/client/share";
import { ROUTE_HEX, TIER_HEX, TIER_RADIUS } from "@/lib/client/colors";
import {
  comparisonHeadline,
  nearestPointOnSegments,
  sameStartFinish,
  summarizeRoute,
  type HeadlineFeature,
  type RouteSide,
} from "@/lib/engine";
import type { Evidence } from "@/components/map/evidence";
import type { MatchedFeature, Route } from "@/lib/engine/types";

const END_HEX = "#ece9e1";

function routeEnds(r: Route): { start: [number, number]; finish: [number, number] } {
  const first = r.segments[0].coords[0];
  const lastCoords = r.segments[r.segments.length - 1].coords;
  return { start: first, finish: lastCoords[lastCoords.length - 1] };
}
export function CompareView() {
  const router = useRouter();
  const { routes, ready } = useRoutes();
  const { state, retry } = useMatches(routes);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const pair = routes.slice(0, 2);
  const sameEnds = pair.length === 2 ? sameStartFinish(pair[0], pair[1]) : null;

  const data = useMemo(() => {
    if (state.status !== "ok" || pair.length < 2) return null;
    const [a, b] = pair;
    const ma = state.byRoute[a.id] ?? [];
    const mb = state.byRoute[b.id] ?? [];
    const sa = summarizeRoute(a, ma);
    const sb = summarizeRoute(b, mb);
    const side = (r: Route, matches: MatchedFeature[], lengthKm: number): RouteSide => {
      const tier1 = matches.filter((m) => m.tier === 1);
      const nearest = tier1[0] ?? null;
      const hf: HeadlineFeature | null = nearest
        ? {
            objectid: nearest.objectid,
            ftr_type: nearest.ftr_type,
            topo_name: nearest.topo_name,
            topo_date: nearest.topo_date,
            topo_scale: nearest.topo_scale,
            distanceM: nearest.distanceM,
          }
        : null;
      return { name: r.name, lengthKm, total: matches.length, tier1Count: tier1.length, nearest: hf };
    };
    return {
      a,
      b,
      ma,
      mb,
      sa,
      sb,
      headline: comparisonHeadline({
        sameEnds: sameEnds?.same ?? false,
        a: side(a, ma, sa.lengthKm),
        b: side(b, mb, sb.lengthKm),
      }),
    };
  }, [state, pair, sameEnds]);

  const selected = useMemo(() => {
    if (selectedId == null || !data) return null;
    const inA = data.ma.find((m) => m.objectid === selectedId);
    if (inA) return { feature: inA, route: data.a };
    const inB = data.mb.find((m) => m.objectid === selectedId);
    if (inB) return { feature: inB, route: data.b };
    return null;
  }, [selectedId, data]);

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

  const mapProps = useMemo(() => {
    if (!data) return null;
    const ea = routeEnds(data.a);
    const eb = routeEnds(data.b);
    const mid = (p: [number, number], q: [number, number]): [number, number] => [
      (p[0] + q[0]) / 2,
      (p[1] + q[1]) / 2,
    ];
    const start = mid(ea.start, eb.start);
    const finish = mid(ea.finish, eb.finish);
    const shafts = [...data.ma, ...data.mb].filter((m) => m.tier === 1);
    return {
      lines: [data.a, data.b].map((r, i) => ({
        id: r.id,
        color: ROUTE_HEX[i],
        width: 4,
        parts: r.segments.map((s) => s.coords),
      })),
      points: [
        ...shafts.map((m) => ({
          id: m.objectid,
          lon: m.lon,
          lat: m.lat,
          color: TIER_HEX[1],
          radius: TIER_RADIUS[1],
          selected: m.objectid === selectedId,
        })),
        { id: -1, lon: start[0], lat: start[1], color: END_HEX, radius: 6, label: "Start" },
        { id: -2, lon: finish[0], lat: finish[1], color: END_HEX, radius: 6, label: "Finish" },
      ],
      fitBounds: routesBBox(pair),
      fitKey: pair.map((r) => r.id).join(",") + `#${selectedId ?? ""}`,
    };
  }, [data, selectedId, pair]);

  if (!ready)
    return (
      <div className="mx-auto max-w-6xl px-5 py-10">
        <LoadingBlock label="Loading routes…" />
      </div>
    );

  if (routes.length < 2) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-16">
        <p className="font-display text-2xl">Compare needs two routes</p>
        <p className="mt-2 text-sm text-muted-foreground">
          Load the demo, which has two routes that share a start and finish, or add a second GPX on the Route Check
          page.
        </p>
        {routes.length === 0 ? (
          <div className="mt-6">
            <EmptyRoutes />
          </div>
        ) : (
          <Link
            href="/check?demo=1"
            className="mt-6 inline-block rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            Load the Central City demo
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Compare</p>

      {state.status === "loading" && (
        <div className="mt-8">
          <LoadingBlock />
        </div>
      )}
      {state.status === "error" && (
        <div className="mt-8">
          <ErrorBlock message={state.message} onRetry={retry} />
        </div>
      )}

      {data && mapProps && (
        <>
          {/* The decision, generated from engine output. */}
          <h1 className="font-display mt-3 max-w-4xl text-2xl leading-snug sm:text-3xl" data-testid="headline">
            {data.headline.headline}
          </h1>
          <p className="mt-2 max-w-3xl text-sm text-muted-foreground" data-testid="headline-support">
            {data.headline.support}
          </p>

          {/* Shared map (or SVG fallback) above the two cards. */}
          <section className="mt-6" aria-label="Shared map of both routes">
            <MapSurface
              ariaLabel="Compare map of both routes with shared endpoints and recorded shafts"
              className="h-[420px]"
              basemap="map"
              lines={mapProps.lines}
              points={mapProps.points}
              onPointClick={(id) => {
                if (id > 0) setSelectedId(id);
              }}
              fitKey={mapProps.fitKey}
              fitBounds={mapProps.fitBounds}
              evidence={evidence}
            />
            <p className="mt-2 text-xs text-muted-foreground">
              Amber: recorded shaft positions from the USGS dataset. Click one to draw the measured line. Map snapshot;
              positional accuracy of old maps can be tens of metres.
            </p>
          </section>

          {/* One clear payoff action. */}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button
              size="lg"
              onClick={() => router.push(`/report#z=${encodeRoutes(pair)}`)}
              data-testid="create-report"
            >
              Create shareable report
            </Button>
            <Link
              href="/check"
              className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
            >
              Open in Route Check
            </Link>
          </div>

          <div className="mt-6 grid gap-6 md:grid-cols-2">
            {[
              { route: data.a, summary: data.sa, matches: data.ma },
              { route: data.b, summary: data.sb, matches: data.mb },
            ].map((c, i) => (
              <RouteCard
                key={c.route.id}
                route={c.route}
                summary={c.summary}
                matches={c.matches}
                color={ROUTE_HEX[i]}
                selectedId={selectedId}
                onSelect={(f) => setSelectedId(f.objectid === selectedId ? null : f.objectid)}
              />
            ))}
          </div>

          {selected && (
            <p className="mt-4 rounded-xl border border-accent/40 bg-accent/10 p-4 text-sm" data-testid="evidence-note">
              Highlighted: {selected.feature.ftr_type}, {Math.round(selected.feature.distanceM)} m from{" "}
              {selected.route.name}. Recorded on the {selected.feature.topo_name} {selected.feature.topo_date} map
              (1:{selected.feature.topo_scale}), objectid {selected.feature.objectid}. Condition today unknown.
            </p>
          )}
        </>
      )}
    </div>
  );
}

