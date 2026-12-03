"use client";

import { useEffect, useState } from "react";
import { MapSurface, type MapLine, type MapPoint } from "@/components/map/map-surface";
import { Button } from "@/components/ui/button";
import { loadDemoRoutes } from "@/lib/client/demo";
import { routesBBox } from "@/lib/client/use-matches";
import { TIER_HEX } from "@/lib/client/colors";
import type { Route } from "@/lib/engine/types";

// Verified against the recorded USGS fixture (fixtures/mines_centralcity_bbox.json, objectid 202224)
// and the engine acceptance test (tests/acceptance/central-city.test.ts): 1 feature within 50 m on
// Route A, 4 m from the route, Mine Shaft, Central City 1972 topo map. Route B has 0.
const SHAFT = {
  objectid: 202224,
  lon: -105.51351787799996,
  lat: 39.81249141500007,
};

const GOLD = "#d8ad50";
const TEAL = "#8eb5b2";

const ROUTE_CARDS = [
  {
    key: "A",
    title: "Route A",
    name: "Fast Money + Hard Money",
    rows: [
      ["Distance", "1.85 km"],
      ["Recorded mine features within 50 m", "1"],
      ["Feature type", "Mine Shaft"],
      ["Historical map year", "1972"],
      ["Recorded distance from route", "approximately 4 m"],
    ],
    accent: GOLD,
  },
  {
    key: "B",
    title: "Route B",
    name: "Easy Money",
    rows: [
      ["Distance", "2.96 km"],
      ["Recorded mine features within 50 m", "0"],
    ],
    accent: TEAL,
  },
] as const;

export function CentralCityEvidence({ onOpen, busy }: { onOpen: () => void; busy: boolean }) {
  const [routes, setRoutes] = useState<Route[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    loadDemoRoutes()
      .then((r) => live && setRoutes(r))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);

  const lines: MapLine[] | null = routes
    ? routes.map((r, i) => ({
        id: r.id,
        color: i === 0 ? GOLD : TEAL,
        width: 4,
        parts: r.segments.map((s) => s.coords),
      }))
    : null;

  // Shared endpoints, read from the first and last recorded points of the real GPX tracks.
  const first = routes?.[0]?.segments[0]?.coords[0];
  const lastSeg = routes?.[0]?.segments.at(-1)?.coords;
  const last = lastSeg?.[lastSeg.length - 1];
  const points: MapPoint[] = [
    { id: SHAFT.objectid, lon: SHAFT.lon, lat: SHAFT.lat, color: TIER_HEX[1], radius: 7, label: "Mine Shaft" },
    ...(first ? [{ id: -1, lon: first[0], lat: first[1], color: "#ece9e1", radius: 5, label: "Start" }] : []),
    ...(last ? [{ id: -2, lon: last[0], lat: last[1], color: "#ece9e1", radius: 5, label: "Finish" }] : []),
  ];

  const bbox = routes ? routesBBox(routes) : null;

  return (
    <section id="evidence" aria-labelledby="evidence-title" className="mx-auto max-w-6xl px-5 pb-16 pt-4">
      <p className="text-sm font-medium text-[color:var(--evidence-gold)]">Central City, Colorado</p>
      <h2 id="evidence-title" className="font-display mt-3 text-3xl leading-tight sm:text-4xl">
        Same start. Same destination. Different history.
      </h2>
      <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted-foreground">
        Two real trails. One historical mine shaft record. Discover what modern trail maps may not show.
      </p>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <figure className="flex flex-col gap-3">
          {lines && bbox ? (
            <MapSurface
              ariaLabel="Map of Route A and Route B from the same start to the same finish, with one recorded mine shaft"
              className="h-[340px] rounded-2xl border border-border sm:h-[420px]"
              basemap="map"
              lines={lines}
              points={points}
              fitKey="central-city-evidence"
              fitBounds={bbox}
            />
          ) : (
            <div
              className="flex h-[340px] items-center justify-center rounded-2xl border border-border bg-card/60 text-sm text-muted-foreground sm:h-[420px]"
              role="status"
            >
              {failed ? "The map could not load. The comparison still works." : "Loading the map…"}
            </div>
          )}
          <figcaption className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
            <span className="flex items-center gap-2">
              <span aria-hidden="true" className="inline-block h-0.5 w-5" style={{ background: GOLD }} />
              Route A
            </span>
            <span className="flex items-center gap-2">
              <span aria-hidden="true" className="inline-block h-0.5 w-5" style={{ background: TEAL }} />
              Route B
            </span>
            <span className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ background: TIER_HEX[1] }}
              />
              Recorded mine shaft (USGS)
            </span>
          </figcaption>
        </figure>

        <div className="flex flex-col gap-4">
          {ROUTE_CARDS.map((c) => (
            <article
              key={c.key}
              className="rounded-xl border border-border bg-card/70 p-5"
              style={{ borderLeft: `3px solid ${c.accent}` }}
            >
              <p className="font-display text-lg">{c.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{c.name}</p>
              <dl className="mt-4 grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm">
                {c.rows.map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="text-right tabular-nums">{v}</dd>
                  </div>
                ))}
              </dl>
              {c.key === "A" && (
                <p className="mt-4 text-xs text-muted-foreground">
                  Source:{" "}
                  <a
                    href="https://energy.usgs.gov/arcgis/rest/services/Hosted/USMin_Symbols/FeatureServer/0/query?where=objectid%3D202224&outFields=*&f=html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline decoration-border underline-offset-4 hover:text-foreground"
                  >
                    USGS record 202224 ↗
                  </a>
                </p>
              )}
            </article>
          ))}
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-xl text-sm text-muted-foreground">
          Historical records do not establish present-day conditions. Zero recorded features does not mean a route is
          safe.
        </p>
        <Button size="lg" variant="outline" onClick={onOpen} disabled={busy} className="h-11 shrink-0 px-5">
          Open the route comparison
        </Button>
      </div>
    </section>
  );
}
