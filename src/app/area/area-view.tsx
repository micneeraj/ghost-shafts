"use client";

import { useEffect, useMemo, useState } from "react";
import { MapSurface, type Basemap } from "@/components/map/map-surface";
import { ErrorBlock, LoadingBlock } from "@/components/ui-states";
import { TierLegend } from "@/components/tier";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fetchMines, fetchTrails, type Bbox } from "@/lib/client/use-matches";
import { TIER_HEX } from "@/lib/client/colors";
import { matchRoute, routeLengthMeters } from "@/lib/engine";
import type { MatchedFeature, MineFeature, Tier, Trail } from "@/lib/engine/types";

const CENTRAL_CITY: Bbox = [-105.56, 39.76, -105.45, 39.84];
const MAX_SPAN_DEG = 1;

interface Row {
  name: string;
  lengthKm: number;
  counts: Record<Tier, number>;
  total: number;
  nearest: number | null;
  matches: MatchedFeature[];
}

interface AreaResult {
  key: string;
  data?: { trails: Trail[]; mines: MineFeature[] };
  error?: string;
  fetchedAt?: string;
}

const EMPTY_MINES: MineFeature[] = [];

type SortKey = "name" | "lengthKm" | "total" | "nearest" | "t1" | "t2" | "t3" | "t4";

export function AreaView() {
  const [bbox, setBbox] = useState<Bbox>(CENTRAL_CITY);
  const [custom, setCustom] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [basemap, setBasemap] = useState<Basemap>("map");
  const [drawError, setDrawError] = useState<string | null>(null);
  const [result, setResult] = useState<AreaResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "total", dir: -1 });
  const requestKey = `${bbox.join(",")}#${attempt}`;

  useEffect(() => {
    const ctrl = new AbortController();
    Promise.all([fetchTrails([bbox], ctrl.signal), fetchMines([bbox], ctrl.signal)])
      .then(([trails, mines]) => {
        if (!ctrl.signal.aborted)
          setResult({ key: requestKey, data: { trails, mines }, fetchedAt: new Date().toISOString() });
      })
      .catch((e: unknown) => {
        if (!ctrl.signal.aborted)
          setResult({ key: requestKey, error: e instanceof Error ? e.message : "USGS service didn't respond, retry." });
      });
    return () => ctrl.abort();
  }, [bbox, requestKey]);

  const current = result && result.key === requestKey ? result : null;
  const data = current?.data ?? null;
  const error = current?.error ?? null;
  const loading = current === null;
  const fetchedAt = current?.fetchedAt ?? null;

  const rows: Row[] = useMemo(() => {
    if (!data) return [];
    const byName = new Map<string, Trail["segments"]>();
    for (const t of data.trails) byName.set(t.name, [...(byName.get(t.name) ?? []), ...t.segments]);
    return [...byName.entries()].map(([name, segments]) => {
      const matches = matchRoute({ id: name, name, segments }, data.mines);
      const counts: Record<Tier, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
      for (const m of matches) counts[m.tier]++;
      return {
        name,
        lengthKm: routeLengthMeters(segments) / 1000,
        counts,
        total: matches.length,
        nearest: matches.length ? Math.min(...matches.map((m) => m.distanceM)) : null,
        matches,
      };
    });
  }, [data]);

  const sorted = useMemo(() => {
    const val = (r: Row, k: SortKey): number | string => {
      switch (k) {
        case "name":
          return r.name;
        case "lengthKm":
          return r.lengthKm;
        case "total":
          return r.total;
        case "nearest":
          return r.nearest ?? Number.POSITIVE_INFINITY;
        case "t1":
          return r.counts[1];
        case "t2":
          return r.counts[2];
        case "t3":
          return r.counts[3];
        case "t4":
          return r.counts[4];
      }
    };
    return [...rows].sort((a, b) => {
      const x = val(a, sort.key),
        y = val(b, sort.key);
      if (x < y) return -1 * sort.dir;
      if (x > y) return 1 * sort.dir;
      return a.name.localeCompare(b.name);
    });
  }, [rows, sort]);

  const withFeatures = rows.filter((r) => r.total > 0).length;
  const areaMines = data?.mines ?? EMPTY_MINES;
  const featureTrailSet = new Set(rows.filter((r) => r.total > 0).map((r) => r.name));

  const lines = useMemo(
    () =>
      (data?.trails ?? []).map((t) => ({
        id: t.name,
        color: featureTrailSet.has(t.name) ? "#ece9e1" : "#4b5560",
        width: featureTrailSet.has(t.name) ? 3 : 2,
        parts: t.segments.map((s) => s.coords),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, withFeatures],
  );

  const points = useMemo(
    () =>
      areaMines.map((m) => ({
        id: m.objectid,
        lon: m.lon,
        lat: m.lat,
        color: TIER_HEX[tierOf(m.ftr_type)],
        radius: 3,
      })),
    [areaMines],
  );

  function sortBy(key: SortKey) {
    setSort((s) => (s.key === key ? { key, dir: (s.dir * -1) as 1 | -1 } : { key, dir: key === "name" ? 1 : -1 }));
  }

  function onBoxDrawn(b: Bbox) {
    const spanX = b[2] - b[0],
      spanY = b[3] - b[1];
    if (spanX > MAX_SPAN_DEG || spanY > MAX_SPAN_DEG) {
      setDrawError("That area is too large. Draw up to about 1° across (roughly 85 km).");
      return;
    }
    setDrawError(null);
    setCustom(true);
    setBbox(b);
    setDrawing(false);
  }

  const header = (k: SortKey, label: string, align: "left" | "right" = "right") => (
    <TableHead className={align === "right" ? "text-right" : ""}>
      <button
        type="button"
        onClick={() => sortBy(k)}
        className="inline-flex items-center gap-1 hover:text-foreground"
        aria-label={`Sort by ${label}`}
      >
        {label}
        <span aria-hidden="true" className="text-xs">
          {sort.key === k ? (sort.dir === 1 ? "▲" : "▼") : ""}
        </span>
      </button>
    </TableHead>
  );

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Area Scan</p>
      <h1 className="font-display text-3xl sm:text-4xl">Every official trail in an area, checked</h1>
      <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
        Official trails come from the USGS National Map (transportation layer 37). Informal paths, social trails, and
        quarry swimming spots are not in that dataset, so they are not counted here.
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-lg border border-border bg-card p-1 text-sm">
          <button
            type="button"
            aria-pressed={!custom}
            onClick={() => {
              setCustom(false);
              setBbox(CENTRAL_CITY);
              setDrawError(null);
            }}
            className={`rounded-md px-3 py-1.5 ${!custom ? "bg-secondary text-foreground" : "text-muted-foreground"}`}
          >
            Central City, CO
          </button>
          <button
            type="button"
            aria-pressed={custom}
            onClick={() => setDrawing((d) => !d)}
            className={`rounded-md px-3 py-1.5 ${custom || drawing ? "bg-secondary text-foreground" : "text-muted-foreground"}`}
          >
            {drawing ? "Draw a rectangle on the map…" : "Draw a custom area"}
          </button>
        </div>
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
              className={`rounded-md px-3 py-1.5 ${basemap === b ? "bg-secondary text-foreground" : "text-muted-foreground"}`}
            >
              {b === "map" ? "Map" : "Satellite"}
            </button>
          ))}
        </div>
        {basemap === "satellite" && (
          <p className="text-xs text-muted-foreground">Satellite view (context only, not verification)</p>
        )}
      </div>
      {drawError && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {drawError}
        </p>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <MapSurface
            ariaLabel="Area scan map of official trails and recorded mine features"
            className="h-[460px]"
            basemap={basemap}
            lines={lines}
            points={points}
            fitKey={bbox.join(",")}
            fitBounds={bbox}
            drawEnabled={drawing}
            onBoxDrawn={onBoxDrawn}
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <TierLegend />
            <p className="text-xs text-muted-foreground">Light lines: trails with a feature within 50 m. Dark: none.</p>
          </div>
        </div>

        <div className="min-w-0 space-y-4">
          {loading && <LoadingBlock label="Scanning official trails and recorded features…" />}
          {error && <ErrorBlock message={error} onRetry={() => setAttempt((n) => n + 1)} />}
          {data && !loading && (
            <>
              <Card className="print-card p-5">
                <p className="font-display text-2xl tabular-nums">
                  {rows.length} <span className="text-base text-muted-foreground">distinct official trail names</span>
                </p>
                <p className="mt-1 text-sm">
                  <span className="font-semibold tabular-nums">{withFeatures}</span> of them have at least one recorded
                  mine feature within 50 m.
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {areaMines.length} USGS mine features in this area. {data.trails.length} trail parts from USGS.
                  {fetchedAt && ` Queried ${new Date(fetchedAt).toLocaleString()}.`}
                </p>
              </Card>
              {rows.length === 0 && (
                <div className="rounded-xl border border-dashed border-foreground/20 p-5 text-sm text-muted-foreground">
                  No official trails in this area in the USGS trail layer.
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {data && rows.length > 0 && (
        <div className="mt-8 overflow-x-auto rounded-xl border border-border bg-card/70">
          <Table>
            <TableHeader>
              <TableRow>
                {header("name", "Trail", "left")}
                {header("lengthKm", "Length (km)")}
                {header("t1", "Shafts")}
                {header("t2", "Adits")}
                {header("t3", "Prospect pits")}
                {header("t4", "Other")}
                {header("total", "Total")}
                {header("nearest", "Nearest (m)")}
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((r) => (
                <TableRow key={r.name}>
                  <TableCell className="font-medium">{r.name}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.lengthKm.toFixed(2)}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.counts[1]}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.counts[2]}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.counts[3]}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.counts[4]}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{r.total}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {r.nearest === null ? "none within 50 m" : Math.round(r.nearest)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {data && rows.length > 0 && (
        <p className="mt-3 text-xs text-muted-foreground">
          A feature near two trails is counted for each trail. Counts are per trail name, so the totals do not add up to
          the area total.
        </p>
      )}
    </div>
  );
}

function tierOf(t: string): Tier {
  const s = t.toLowerCase();
  if (s.includes("shaft")) return 1;
  if (s === "adit") return 2;
  if (s.includes("prospect pit")) return 3;
  return 4;
}

