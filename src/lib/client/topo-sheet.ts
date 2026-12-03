"use client";

import { useEffect, useState } from "react";
import type { MatchedFeature } from "@/lib/engine/types";

export type Sheet =
  | { state: "loading" }
  | { state: "found"; url: string; title: string }
  | { state: "none"; reason: string }
  | { state: "error" };

/** Looks up the scanned USGS sheet for one record. Shared by Check, Compare and Report. */
export function useTopoSheet(feat: MatchedFeature | null): Sheet {
  const [result, setResult] = useState<{ id: number; sheet: Sheet } | null>(null);
  useEffect(() => {
    if (!feat) return;
    const id = feat.objectid;
    const ctrl = new AbortController();
    const q = new URLSearchParams({
      lon: String(feat.lon),
      lat: String(feat.lat),
      topo_name: feat.topo_name,
      topo_date: String(feat.topo_date),
      topo_scale: feat.topo_scale,
      scanid: feat.scanid == null ? "" : String(feat.scanid),
    });
    fetch(`/api/topo-lookup?${q}`, { signal: ctrl.signal })
      .then(async (r) => {
        const j = await r.json();
        if (ctrl.signal.aborted) return;
        if (!r.ok) setResult({ id, sheet: { state: "error" } });
        else if (j.found) setResult({ id, sheet: { state: "found", url: j.url, title: j.title } });
        else setResult({ id, sheet: { state: "none", reason: j.reason ?? "No matching sheet." } });
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setResult({ id, sheet: { state: "error" } });
      });
    return () => ctrl.abort();
  }, [feat]);
  if (!feat || !result || result.id !== feat.objectid) return { state: "loading" };
  return result.sheet;
}
