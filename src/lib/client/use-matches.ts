"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { matchRoute } from "@/lib/engine/match";
import { paddedBBox } from "@/lib/engine/geo";
import type { MatchedFeature, MineFeature, Route, Trail } from "@/lib/engine/types";

export type Bbox = [number, number, number, number];

export class ApiError extends Error {
  constructor(
    message: string,
    public retryable = true,
  ) {
    super(message);
  }
}

/** Splits a bbox into tiles no bigger than `max` degrees (the API accepts up to 1°). */
export function tileBBox(b: Bbox, max = 0.5): Bbox[] {
  const [minX, minY, maxX, maxY] = b;
  const nx = Math.max(1, Math.ceil((maxX - minX) / max));
  const ny = Math.max(1, Math.ceil((maxY - minY) / max));
  const out: Bbox[] = [];
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++)
      out.push([
        minX + ((maxX - minX) * i) / nx,
        minY + ((maxY - minY) * j) / ny,
        minX + ((maxX - minX) * (i + 1)) / nx,
        minY + ((maxY - minY) * (j + 1)) / ny,
      ]);
  return out;
}

async function apiGet<T>(url: string, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { signal });
  } catch {
    throw new ApiError("USGS service didn't respond, retry.");
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(body.error ?? `Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

export async function fetchMines(bboxes: Bbox[], signal?: AbortSignal): Promise<MineFeature[]> {
  const tiles = bboxes.flatMap((b) => tileBBox(b));
  const seen = new Map<number, MineFeature>();
  for (let i = 0; i < tiles.length; i += 4) {
    const batch = tiles.slice(i, i + 4);
    const parts = await Promise.all(
      batch.map((t) => apiGet<{ features: MineFeature[] }>(`/api/mines?bbox=${t.join(",")}`, signal)),
    );
    for (const p of parts) for (const f of p.features) seen.set(f.objectid, f);
  }
  return [...seen.values()];
}

export async function fetchTrails(bboxes: Bbox[], signal?: AbortSignal): Promise<Trail[]> {
  const tiles = bboxes.flatMap((b) => tileBBox(b));
  const byKey = new Map<string, Trail>();
  for (let i = 0; i < tiles.length; i += 4) {
    const batch = tiles.slice(i, i + 4);
    const parts = await Promise.all(
      batch.map((t) => apiGet<{ trails: Trail[] }>(`/api/trails?bbox=${t.join(",")}`, signal)),
    );
    for (const p of parts)
      for (const t of p.trails) {
        // A trail crossing tile edges is returned by both tiles: keep one copy of each path.
        const existing = byKey.get(t.name);
        if (!existing) {
          byKey.set(t.name, { name: t.name, segments: [...t.segments] });
        } else {
          const keys = new Set(existing.segments.map((s) => s.coords.map((c) => c.join(",")).join(";")));
          for (const s of t.segments) {
            const k = s.coords.map((c) => c.join(",")).join(";");
            if (!keys.has(k)) existing.segments.push(s);
          }
        }
      }
  }
  return [...byKey.values()];
}

export function routesBBox(routes: Route[]): Bbox | null {
  if (routes.length === 0) return null;
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const r of routes) {
    const [a, b, c, d] = paddedBBox(r.segments, 60);
    minX = Math.min(minX, a);
    minY = Math.min(minY, b);
    maxX = Math.max(maxX, c);
    maxY = Math.max(maxY, d);
  }
  return [minX, minY, maxX, maxY];
}

export type MatchState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ok"; mines: MineFeature[]; byRoute: Record<string, MatchedFeature[]>; fetchedAt: string };

interface MatchResult {
  key: string;
  state: MatchState;
}

/** Fetches USGS mine features for the routes' padded bbox and matches each route client-side. */
export function useMatches(routes: Route[]) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<MatchResult | null>(null);
  const key = useMemo(
    () =>
      routes
        .map((r) => `${r.id}:${r.segments.map((s) => s.coords.length + ":" + s.coords[0]?.join(",")).join("|")}`)
        .join("#"),
    [routes],
  );
  const requestKey = `${key}#${attempt}`;

  useEffect(() => {
    const bb = routesBBox(routes);
    if (!bb) return;
    const ctrl = new AbortController();
    fetchMines([bb], ctrl.signal)
      .then((mines) => {
        if (ctrl.signal.aborted) return;
        const byRoute: Record<string, MatchedFeature[]> = {};
        for (const r of routes) byRoute[r.id] = matchRoute(r, mines);
        setResult({ key: requestKey, state: { status: "ok", mines, byRoute, fetchedAt: new Date().toISOString() } });
      })
      .catch((e: unknown) => {
        if (ctrl.signal.aborted) return;
        setResult({
          key: requestKey,
          state: { status: "error", message: e instanceof Error ? e.message : "Unknown error" },
        });
      });
    return () => ctrl.abort();
    // requestKey covers route identity and geometry; routes is read at request time.
  }, [routes, requestKey]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  if (routes.length === 0) return { state: { status: "idle" } as MatchState, retry };
  const state = result && result.key === requestKey ? result.state : ({ status: "loading" } as MatchState);
  return { state, retry };
}
